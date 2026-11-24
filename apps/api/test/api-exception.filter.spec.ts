import { ArgumentsHost, ConflictException } from '@nestjs/common';
import { ErrorCode } from '@qcc/shared';
import { ApiExceptionFilter } from '../src/common/filters/api-exception.filter';

describe('ApiExceptionFilter', () => {
  it('preserves a specific error code from a Nest exception response object', () => {
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({
        getRequest: () => ({ url: '/api/projects/project-id/cycles' }),
        getResponse: () => ({ status }),
      }),
    } as unknown as ArgumentsHost;

    new ApiExceptionFilter().catch(
      new ConflictException(ErrorCode.ProjectCycleActiveExists),
      host,
    );

    expect(status).toHaveBeenCalledWith(409);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 409,
        code: ErrorCode.ProjectCycleActiveExists,
        message: ErrorCode.ProjectCycleActiveExists,
      }),
    );
  });
});
