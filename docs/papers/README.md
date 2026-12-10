# Related papers and projects

A reading list for taking this robot further. Every link was opened when the entry was added.
**Read first** marks the four to start with.

## How does the learning algorithm work, and which details decide whether it works?

| | Paper | What to take from it for this robot |
| --- | --- | --- |
| **Read first** | John Schulman, Filip Wolski, Prafulla Dhariwal, Alec Radford, Oleg Klimov. *Proximal Policy Optimization Algorithms.* arXiv, 2017. [link](https://arxiv.org/abs/1707.06347) | The algorithm every skill here is trained with; read it before writing PPO from scratch as `docs/13-next-steps.md` proposes. |
| | John Schulman, Philipp Moritz, Sergey Levine, Michael Jordan, Pieter Abbeel. *High-Dimensional Continuous Control Using Generalized Advantage Estimation.* ICLR, 2016. [link](https://arxiv.org/abs/1506.02438) | The advantage estimator inside PPO and the meaning of its two discount parameters, which matter for a short episode such as a 0.7 s get-up. |
| | Marcin Andrychowicz, Anton Raichuk, Piotr Stańczyk, et al. *What Matters in On-Policy Reinforcement Learning? A Large-Scale Empirical Study.* ICLR, 2021. [link](https://arxiv.org/abs/2006.05990) | A large study of on-policy design choices, a better guide than intuition for the Optuna searches in `tune.py`. |
| | Shengyi Huang, Rousslan Fernand Julien Dossa, Antonin Raffin, Anssi Kanervisto, Weixun Wang. *The 37 Implementation Details of Proximal Policy Optimization.* ICLR Blog Track, 2022. [link](https://iclr-blog-track.github.io/2022/03/25/ppo-implementation-details/) | The list to check a hand-written PPO against when comparing it with Stable-Baselines3 on `getup`. |
| | Antonin Raffin, Ashley Hill, Adam Gleave, Anssi Kanervisto, Maximilian Ernestus, Noah Dormann. *Stable-Baselines3: Reliable Reinforcement Learning Implementations.* JMLR, 2021. [link](https://jmlr.org/papers/v22/20-1364.html) | The library used in `sim/`, with its design choices and defaults stated. |
| | Rishabh Agarwal, Max Schwarzer, Pablo Samuel Castro, Aaron Courville, Marc G. Bellemare. *Deep Reinforcement Learning at the Edge of the Statistical Precipice.* NeurIPS, 2021. [link](https://arxiv.org/abs/2108.13264) | How to report results over few seeds with honest intervals, for the success rates in `policies/metrics/` and the bars a skill must clear. |

## How does a policy cross from MuJoCo to the real robot?

| | Paper | What to take from it for this robot |
| --- | --- | --- |
| **Read first** | Jie Tan, Tingnan Zhang, Erwin Coumans, Atil Iscen, Yunfei Bai, Danijar Hafner, Steven Bohez, Vincent Vanhoucke. *Sim-to-Real: Learning Agile Locomotion For Quadruped Robots.* RSS, 2018. [link](https://arxiv.org/abs/1804.10332) | System identification of the actuator and the latency first, randomisation second: the order the bench bring-up and `docs/11-sysid-and-tuning.md` follow. |
| | Josh Tobin, Rachel Fong, Alex Ray, Jonas Schneider, Wojciech Zaremba, Pieter Abbeel. *Domain Randomization for Transferring Deep Neural Networks from Simulation to the Real World.* IROS, 2017. [link](https://arxiv.org/abs/1703.06907) | The original argument for randomising the simulator so that the real world looks like one more sample. |
| | Xue Bin Peng, Marcin Andrychowicz, Wojciech Zaremba, Pieter Abbeel. *Sim-to-Real Transfer of Robotic Control with Dynamics Randomization.* ICRA, 2018. [link](https://arxiv.org/abs/1710.06537) | Randomising dynamics (mass, friction, delay) and giving the policy memory to identify them; the case for a history of past targets in the observation. |
| | Jemin Hwangbo, Joonho Lee, Alexey Dosovitskiy, Dario Bellicoso, Vassilios Tsounis, Vladlen Koltun, Marco Hutter. *Learning Agile and Dynamic Motor Skills for Legged Robots.* Science Robotics, 2019. [link](https://arxiv.org/abs/1901.08652) | A learned actuator model from logged data, an option if the hand-built MG90S model in `servo.py` does not match the bench. |
| | OpenAI, Marcin Andrychowicz, Bowen Baker, et al. *Learning Dexterous In-Hand Manipulation.* arXiv, 2018. [link](https://arxiv.org/abs/1808.00177) | Randomising observation noise, delays and actuator behaviour at scale, and an honest account of which ones mattered. |
| | Yevgen Chebotar, Ankur Handa, Viktor Makoviychuk, Miles Macklin, Jan Issac, Nathan Ratliff, Dieter Fox. *Closing the Sim-to-Real Loop: Adapting Simulation Randomization with Real World Experience.* ICRA, 2019. [link](https://arxiv.org/abs/1810.05687) | Tune the randomisation ranges from real rollouts instead of widening them blindly, the use for the hardware-in-the-loop logs. |
| | Lerrel Pinto, Marcin Andrychowicz, Peter Welinder, Wojciech Zaremba, Pieter Abbeel. *Asymmetric Actor Critic for Image-Based Robot Learning.* RSS, 2018. [link](https://arxiv.org/abs/1710.06542) | Give the critic the true state and keep the actor on what the robot measures, which is one of the listed next steps and fits a robot with no joint feedback. |

## How do robots learn to get up, and how could `lean` be learned?

| | Paper | What to take from it for this robot |
| --- | --- | --- |
| | Tianxin Tao, Matthew Wilson, Ruiyu Gou, Michiel van de Panne. *Learning to Get Up.* SIGGRAPH, 2022. [link](https://arxiv.org/abs/2205.00307) | Get-up learned with a curriculum on actuator strength and then slowed down, a route to a gentler `getup_gentle`. |
| | Joonho Lee, Jemin Hwangbo, Marco Hutter. *Robust Recovery Controller for a Quadrupedal Robot using Deep Reinforcement Learning.* arXiv, 2019. [link](https://arxiv.org/abs/1901.07517) | Separate self-righting and standing behaviours chosen by a selector, the same split as the supervisor with fall detection and one policy per skill. |
| **Read first** | Carlos Florensa, David Held, Markus Wulfmeier, Michael Zhang, Pieter Abbeel. *Reverse Curriculum Generation for Reinforcement Learning.* CoRL, 2017. [link](https://arxiv.org/abs/1707.05300) | Start episodes near the goal and move the start states outward: the first idea listed for the unsolved `lean` skill, with the method spelled out. |

## How does a policy run in integer maths on a microcontroller?

| | Paper | What to take from it for this robot |
| --- | --- | --- |
| **Read first** | Benoit Jacob, Skirmantas Kligys, Bo Chen, Menglong Zhu, Matthew Tang, Andrew Howard, Hartwig Adam, Dmitry Kalenichenko. *Quantization and Training of Neural Networks for Efficient Integer-Arithmetic-Only Inference.* CVPR, 2018. [link](https://arxiv.org/abs/1712.05877) | The standard integer inference scheme and quantisation-aware training; compare it with the i16 export and tanh table in `quant.py`, and use the training part if a skill loses accuracy when quantised. |
| | Jonas Eschmann, Dario Albani, Giuseppe Loianno. *Learning to Fly in Seconds.* IEEE Robotics and Automation Letters (arXiv 2023). [link](https://arxiv.org/abs/2311.13081) | A policy trained in simulation and run on a small flight-controller microcontroller, with the choices that made transfer work on the first try. |
| | Srivatsan Krishnan, Maximilian Lam, Sharad Chitlangia, Zishen Wan, Gabriel Barth-Maron, Aleksandra Faust, Vijay Janapa Reddi. *QuaRL: Quantization for Fast and Environmentally Sustainable Reinforcement Learning.* TMLR, 2022. [link](https://arxiv.org/abs/1910.01055) | Measurements of how much precision reinforcement-learning policies need, evidence for how far below 16 bits the export could go. |
| | Bardienus P. Duisterhof, Srivatsan Krishnan, Jonathan J. Cruz, et al. *Learning to Seek: Autonomous Source Seeking with Deep Reinforcement Learning Onboard a Nano Drone Microcontroller.* arXiv, 2019. [link](https://arxiv.org/abs/1909.11236) | A quantised policy running on a microcontroller-class robot end to end, with its memory and timing budget. |
| | Robert David, Jared Duke, Advait Jain, et al. *TensorFlow Lite Micro: Embedded Machine Learning on TinyML Systems.* arXiv, 2020. [link](https://arxiv.org/abs/2010.08678) | How a general inference runtime for microcontrollers is built, a contrast to the hand-written integer MLP in `lazaro-policy` and a guide if the network grows. |

## Open-source projects and datasets

| Project | What to read in it |
| --- | --- |
| [MuJoCo](https://github.com/google-deepmind/mujoco) and its [modeling guide](https://mujoco.readthedocs.io/en/stable/modeling.html) | Actuator, contact and sensor modelling, the parameters behind `model.py`. |
| [MuJoCo Playground](https://github.com/google-deepmind/mujoco_playground) | Training on a GPU with the same model format, the route named in the next steps for sweeps over rewards. |
| [Stable-Baselines3](https://github.com/DLR-RM/stable-baselines3) and [RL Baselines3 Zoo](https://github.com/DLR-RM/rl-baselines3-zoo) | The implementation in use and a set of tuned hyperparameters to compare with. |
| [CleanRL](https://github.com/vwxyzjn/cleanrl) | Single-file PPO to read line by line before writing one. |
| [TinyMaix](https://github.com/sipeed/TinyMaix) and [TensorFlow Lite Micro](https://github.com/tensorflow/tflite-micro) | Two integer inference libraries for microcontrollers, as design references. |
| [Open Duck Mini](https://github.com/apirrone/Open_Duck_Mini) | A hobby robot that crossed from simulation to cheap servos, with its measurements published. |
| [allan_variance_ros](https://github.com/ori-drs/allan_variance_ros) | How gyro and accelerometer noise and bias are measured in practice, for the system-identification step. |

## Where this could go next

- **Close the loop on the bench.** Measure latency, servo response and sensor noise as Tan et al. do, then adapt the randomisation ranges from real logs following Chebotar et al.
- **Solve `lean` with a start-state curriculum.** Apply Florensa et al. with start poses from the kickstand probe, and an asymmetric critic as in Pinto et al.
- **Quantisation-aware training and fewer bits.** Use Jacob et al. and the measurements of Krishnan et al. to test 8-bit weights against the current i16 export, with the bit-exact fixtures as the gate.
- **PPO from scratch, reported properly.** Write it with CleanRL and the 37 details as references, and compare with Stable-Baselines3 using the statistics of Agarwal et al.
