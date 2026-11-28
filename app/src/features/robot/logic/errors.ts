import type { Mode } from './types';

/** What an ack `err` (or a transport failure) means, in words a person can act on. */
export function ackMessage(err: string, mode?: Mode): string {
  switch (err) {
    case 'unknown_op':
      return 'This firmware does not know that command.';
    case 'bad_skill':
      return 'This robot has no such skill.';
    case 'unavailable':
      return 'Not available: the skill was not trained/exported, or the IMU is missing.';
    case 'bad_arg':
      return 'The robot rejected the value (out of range).';
    case 'busy':
      if (mode === 'limp') return 'Busy: the servos are limp. Wake it first.';
      if (mode === 'calibrating') return 'Busy: calibrating. Keep it still.';
      if (mode === 'waking') return 'Busy: still waking up.';
      return 'Busy: wrong mode for that right now.';
    case 'fault':
      return 'The robot is in a fault. Limp clears it, then Wake.';
    case 'timeout':
      return 'No answer from the robot.';
    case 'closed':
      return 'The connection closed before the robot answered.';
    case 'offline':
      return 'Not connected to a robot.';
    default:
      return `The robot said: ${err || 'failed'}.`;
  }
}
