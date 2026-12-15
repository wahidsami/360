import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CreateTaskDto } from './dto/create-task.dto';

describe('CreateTaskDto assessment target URL boundary', () => {
  it.each([
    ['www.anything.com', 'https://www.anything.com'],
    ['anything.com', 'https://anything.com'],
    ['http://anything.com/page', 'http://anything.com/page'],
    ['https://anything.com/page', 'https://anything.com/page'],
  ])('transforms and validates %s', async (input, expected) => {
    const dto = plainToInstance(CreateTaskDto, { title: 'Audit', assessmentTargetUrl: input });
    expect(dto.assessmentTargetUrl).toBe(expected);
    expect(await validate(dto)).toHaveLength(0);
  });

  it('rejects unsupported schemes during API request transformation', () => {
    expect(() => plainToInstance(CreateTaskDto, { title: 'Audit', assessmentTargetUrl: 'javascript:alert(1)' })).toThrow();
  });

  it('rejects malformed normalized hostnames', async () => {
    const dto = plainToInstance(CreateTaskDto, { title: 'Audit', assessmentTargetUrl: 'bad..hostname' });
    expect((await validate(dto)).some((error) => error.property === 'assessmentTargetUrl')).toBe(true);
  });

  it('keeps an empty optional target valid', async () => {
    const dto = plainToInstance(CreateTaskDto, { title: 'Audit', assessmentTargetUrl: '' });
    expect(dto.assessmentTargetUrl).toBe('');
    expect(await validate(dto)).toHaveLength(0);
  });
});
