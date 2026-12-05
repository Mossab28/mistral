# AWS GPUs for this canvas

This canvas has its own AWS key (IAM user `mistral-gpu`) that launches GPU machines and nothing else.

## Commands

`gpu` is on every window's PATH (`/data/.murmell-tools/bin/gpu`).

- `gpu up g6e.xlarge`: launches a machine (us-east-1, on demand, 200 GB disk, ends itself after 12 h) and prints its id once SSM answers (2 to 5 min). Options: `--spot`, `--region us-west-2`, `--disk 500`, `--hours 48` (`0`: no end), `--name run-42`.
- `gpu ls`: the canvas's machines, both regions.
- `gpu run <id> '<shell command>' [timeout-seconds]`: runs as root on the machine through SSM and prints its output (SSM keeps the last 24 000 characters). A long job: `gpu run <id> 'cd /home/ubuntu/x && nohup ./train.sh > train.log 2>&1 &'`, then `gpu run <id> 'tail -n 50 /home/ubuntu/x/train.log'`.
- `gpu send <id> <local path> [remote dir]` and `gpu fetch <id> <remote path> [local dir]`: files both ways, through `s3://mistral-gpu-337227272672` (objects under `xfer/` expire after 7 days: keep checkpoints under another prefix).
- `gpu keep <id> <hours>`: moves the machine's end (`0`: no end).
- `gpu down <id>`: terminates it. Do it as soon as you are done: a GPU left running costs money every hour.
- `aws-gpu <aws command>`: the real AWS CLI with this key. `/data/bin/aws` is Murmell's relay and does not have it. Python with boto3 and the key: `/data/murmell-canvas-c_3384eb56551248cf92b8c51314416829/.awscli/python`.

## Rules (the key refuses anything else)

- Regions us-east-1 and us-west-2, instance families g and p.
- Every instance, volume and spot request tagged `Project=mistral`, IMDSv2, instance profile `mistral-ssm`, security group `sg-07340ae69ab1eedb0` (us-east-1) or `sg-0d09aebb1dc27e635` (us-west-2), which opens no port: machines are reached by SSM only. `gpu up` does all of this.
- Quotas, in vCPU per region: G on demand 8 (a g6.2xlarge or g6e.2xlarge at most), G spot 48 (up to a g6e.12xlarge, 4 L40S), P on demand 8, P spot 64 (up to 4 p5.4xlarge, one H100 each). Over quota, the launch fails with VcpuLimitExceeded or MaxSpotInstanceCountExceeded: ask the person, do not loop.
- Image: AWS Deep Learning AMI, PyTorch 2.14 on Ubuntu 26.04, NVIDIA driver and CUDA installed (another: `GPU_AMI_PARAM=<SSM parameter> gpu up ...`).
- The machine's own `aws` can read and write `s3://mistral-gpu-337227272672`. It has no GitHub key: send code with `gpu send`.
