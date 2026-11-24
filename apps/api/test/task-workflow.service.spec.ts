import {
  AcceptanceStatus,
  TaskReviewResult,
  TaskStatusType,
} from '@qcc/shared';
import { TaskWorkflowService } from '../src/tasks/task-workflow.service';

describe('TaskWorkflowService', () => {
  const workflow = new TaskWorkflowService();
  const acceptedProduction = {
    statusType: TaskStatusType.InProgress,
    acceptance: { status: AcceptanceStatus.Accepted },
    revisionCount: 0,
  };

  it('accepts and declines only pending assignments', () => {
    expect(
      workflow.accept({
        ...acceptedProduction,
        acceptance: { status: AcceptanceStatus.Pending },
      }).acceptance?.status,
    ).toBe(AcceptanceStatus.Accepted);
    expect(() =>
      workflow.decline(acceptedProduction, 'Quá tải'),
    ).toThrow('INVALID_TASK_TRANSITION');
  });

  it('submits accepted production work for internal review', () => {
    expect(workflow.submit(acceptedProduction, 'Bản đầu')).toMatchObject({
      statusType: TaskStatusType.InternalReview,
      submissionNote: 'Bản đầu',
    });
    expect(() =>
      workflow.submit({
        ...acceptedProduction,
        acceptance: { status: AcceptanceStatus.Pending },
      }),
    ).toThrow('INVALID_TASK_TRANSITION');
  });

  it('routes internal approval forward and requests revision with a counter', () => {
    const underReview = {
      ...acceptedProduction,
      statusType: TaskStatusType.InternalReview,
    };
    expect(
      workflow.review(
        underReview,
        'leader-1',
        TaskReviewResult.Approved,
      ),
    ).toMatchObject({ statusType: TaskStatusType.ClientReview });
    expect(
      workflow.review(
        underReview,
        'leader-1',
        TaskReviewResult.RevisionRequired,
        'Sửa tiêu đề',
      ),
    ).toMatchObject({
      statusType: TaskStatusType.Revision,
      revisionCount: 1,
      reviewHistory: [{ source: 'internal', result: 'revision_required' }],
    });
  });

  it('accepting a task in Todo moves it to In progress; elsewhere keeps the column', () => {
    const now = new Date('2026-11-24T08:00:00Z');
    expect(
      workflow.accept(
        { ...acceptedProduction, statusType: TaskStatusType.Todo, acceptance: { status: AcceptanceStatus.Pending } },
        now,
      ),
    ).toMatchObject({ statusType: TaskStatusType.InProgress, statusChangedAt: now });
    expect(
      workflow.accept({ ...acceptedProduction, statusType: TaskStatusType.Revision, acceptance: { status: AcceptanceStatus.Pending } }).statusType,
    ).toBeUndefined();
  });

  it('cannot submit from Todo before work starts', () => {
    expect(() =>
      workflow.submit({ ...acceptedProduction, statusType: TaskStatusType.Todo }),
    ).toThrow('INVALID_TASK_TRANSITION');
  });

  it('counts many feedback rounds without new statuses', () => {
    let state = { ...acceptedProduction };
    for (let round = 1; round <= 3; round++) {
      state = { ...state, ...workflow.submit(state) } as typeof state;
      const back = workflow.review(state, 'leader-1', TaskReviewResult.RevisionRequired, `Vòng ${round}`);
      state = { ...state, ...back } as typeof state;
      expect(state.statusType).toBe(TaskStatusType.Revision);
      expect(state.revisionCount).toBe(round);
    }
  });

  it('routes client approval to Done and client revision back to revision', () => {
    const clientReview = {
      ...acceptedProduction,
      statusType: TaskStatusType.ClientReview,
      revisionCount: 1,
    };
    expect(
      workflow.clientReview(
        clientReview,
        'leader-1',
        TaskReviewResult.Approved,
      ),
    ).toMatchObject({ statusType: TaskStatusType.Done, completedAt: expect.any(Date) });
    expect(
      workflow.clientReview(
        clientReview,
        'leader-1',
        TaskReviewResult.RevisionRequired,
      ),
    ).toMatchObject({
      statusType: TaskStatusType.Revision,
      revisionCount: 2,
      reviewHistory: [{ source: 'client' }],
    });
  });
});
