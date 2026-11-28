//! Runs one skill tick by tick: frame → history → MLP → limiter → targets.
//!
//! The same runner serves hardware-in-the-loop (no policy: the Mac sends the action) so both
//! paths share the frame builder and the limiter.

use lazaro_params::{N_COMMAND, OBS_LEN};

use crate::catalog::SkillId;
use crate::command::CommandGen;
use crate::limits::Limits;
use crate::mlp::{Mlp, MlpError};
use crate::obs::{Frame, FrameInputs, History, MountQ14, Scales, build_frame};

/// One IMU sample as read from the chip.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct ImuRaw {
    /// Accelerometer counts.
    pub accel: [i16; 3],
    /// Gyro counts.
    pub gyro: [i16; 3],
}

/// Policy execution state.
#[derive(Debug, Clone)]
pub struct PolicyRunner {
    /// The running skill.
    pub skill: SkillId,
    policy: Option<&'static Mlp>,
    history: History,
    cmd: CommandGen,
    cmd_override: Option<[i16; N_COMMAND]>,
    /// Last commanded targets (centidegrees).
    pub targets_cdeg: [i32; 2],
    /// Last action (Q12).
    pub action_q12: [i32; 2],
    fresh: bool,
    limits: Limits,
}

impl PolicyRunner {
    /// Prepare a skill starting from the currently commanded `targets_cdeg`.
    /// `policy` is `None` for hardware-in-the-loop.
    #[must_use]
    pub fn new(skill: SkillId, policy: Option<&'static Mlp>, targets_cdeg: [i32; 2], cmd: CommandGen) -> Self {
        let limits = Limits::ROBOT;
        Self {
            skill,
            policy,
            history: History::default(),
            cmd,
            cmd_override: None,
            targets_cdeg,
            action_q12: limits.targets_to_action(targets_cdeg),
            fresh: true,
            limits,
        }
    }

    /// Live command input (lean target, ‰).
    pub fn set_input(&mut self, permille: i32) {
        self.cmd.set_input(permille);
    }

    /// HIL: the host supplies the command inputs.
    pub fn set_command(&mut self, c: [i16; N_COMMAND]) {
        self.cmd_override = Some(c);
    }

    /// Build this tick's frame and push it into the history.
    pub fn observe(&mut self, imu: ImuRaw, gyro_bias: [i16; 3], mount: &MountQ14) -> Frame {
        let generated = self.cmd.step();
        let command_q12 = self.cmd_override.unwrap_or(generated);
        let frame = build_frame(
            &FrameInputs {
                accel_raw: imu.accel,
                gyro_raw: imu.gyro,
                gyro_bias_raw: gyro_bias,
                mount,
                targets_cdeg: self.targets_cdeg,
                action_q12: self.action_q12,
                command_q12,
            },
            &Scales::ROBOT,
        );
        if self.fresh {
            self.history.reset(&frame);
            self.fresh = false;
        } else {
            self.history.push(&frame);
        }
        frame
    }

    /// Run the policy on the history and apply its action. No-op without a policy.
    ///
    /// # Errors
    ///
    /// [`MlpError::Shape`] if the exported network is malformed (caught at boot by `validate`).
    pub fn act(&mut self) -> Result<[i32; 2], MlpError> {
        if let Some(p) = self.policy {
            let x: [i16; OBS_LEN] = self.history.flat();
            let action = p.forward(&x)?;
            self.apply_action(action);
        }
        Ok(self.targets_cdeg)
    }

    /// `observe` + `act`.
    ///
    /// # Errors
    ///
    /// See [`Self::act`].
    pub fn tick(&mut self, imu: ImuRaw, gyro_bias: [i16; 3], mount: &MountQ14) -> Result<[i32; 2], MlpError> {
        self.observe(imu, gyro_bias, mount);
        self.act()
    }

    /// Apply an action (from the policy, or from the Mac in HIL) through the limiter.
    pub fn apply_action(&mut self, action_q12: [i32; 2]) {
        let want = self.limits.actions_to_targets(action_q12);
        self.targets_cdeg = self.limits.step(self.targets_cdeg, want);
        self.action_q12 = action_q12;
    }
}
