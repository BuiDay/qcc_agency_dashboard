import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Action, ErrorCode } from '@qcc/shared';
import { Actor } from '../interfaces/actor.interface';
import { PolicyService } from '../policy/policy.service';
import { REQUIRED_ACTION } from '../decorators/require-permission.decorator';

@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly policy: PolicyService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const action = this.reflector.getAllAndOverride<Action>(REQUIRED_ACTION, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!action) return true;
    const actor = context.switchToHttp().getRequest<{ user?: Actor }>().user;
    if (!actor) throw new UnauthorizedException(ErrorCode.Unauthorized);
    if (
      [
        Action.TasksRead,
        Action.TasksCreate,
        Action.TasksUpdate,
        Action.TasksArchive,
        Action.TasksAccept,
        Action.TasksDecline,
        Action.TasksReschedule,
        Action.TasksRescheduleReview,
        Action.TasksMarkAired,
        Action.ProjectCyclesConfirmKpi,
        Action.TasksSubmit,
        Action.TasksReview,
        Action.TasksClientReview,
        Action.TasksMove,
        Action.TasksAttachmentsAdd,
        Action.TasksAttachmentsRemove,
        Action.TasksCommentCreate,
        Action.TasksCommentDelete,
        Action.ProjectsRead,
        Action.ProjectsCreate,
        Action.ProjectsUpdate,
        Action.ProjectsArchive,
        Action.ProjectsRestore,
        Action.ProjectsManageMembers,
        Action.ProjectsAttachmentsManage,
        Action.ProjectCyclesRead,
        Action.ProjectCyclesManage,
        Action.ProjectCyclesRequestDelay,
        Action.ProjectCyclesSetAcceptanceDate,
        Action.ProjectCyclesReviewDelay,
        Action.WorkloadRead,
        Action.NotificationsRead,
        Action.NotificationsUpdate,
      ].includes(action)
    ) {
      return true;
    }
    return this.policy.can(actor, action, {
      workspaceId: actor.workspaceId,
      ...(action === Action.UserRead ? { userId: actor.userId } : {}),
    });
  }
}
