# Digital Ocean Droplet setup spike (#300)

Owner: Aashma. Checked: 2026-12-14.

**Question:** What server does Later run on, and how do we set it up so anyone on the team can rebuild it?

**Short answer:** A $4 Basic Droplet (512 MB RAM) running Ubuntu 24.04 LTS, with 2 GB swap, a `later` user, git, nginx, Node 26 and Docker installed, and a firewall that allows only SSH, HTTP and HTTPS. nginx serves its test page at the Droplet's IP.

## Droplet

| Setting | Value |
| --- | --- |
| Plan | Basic, Regular, $4/mo: 1 vCPU, 512 MB RAM, 10 GB SSD |
| Image | Ubuntu 24.04 (LTS) x64 |
| Region | New York |
| Networking | Public IPv4 only |
| Login | SSH key only, no root password |
| Name | `later` |

The size was chosen by the professor. Do not resize it without asking.

The IP is shared in the team chat, not in this repo.

## Setup steps

Run these on the Droplet as `root`, starting with `ssh root@<droplet-ip>`.

1. Update the system:
   `apt update && apt upgrade -y`
2. Create the deploy user and give it sudo and the same SSH key:
   `adduser later`
   `usermod -aG sudo later`
   `rsync --archive --chown=later:later ~/.ssh /home/later`
3. Add 2 GB swap, which a 512 MB Droplet needs:
   `fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile`
   `echo '/swapfile none swap sw 0 0' >> /etc/fstab`
4. Install git, nginx, Node 26 and Docker:
   `apt install -y git nginx`
   `curl -fsSL https://deb.nodesource.com/setup_26.x | bash -`
   `apt install -y nodejs`
   `curl -fsSL https://get.docker.com | sh`
   `usermod -aG docker later`
5. Open only SSH, HTTP and HTTPS. Allow OpenSSH before enabling the firewall, or it will lock you out:
   `ufw allow OpenSSH`
   `ufw allow 'Nginx Full'`
   `ufw enable`
6. Reboot to load the updated kernel:
   `reboot`

## Checks

- `http://<droplet-ip>` shows "Welcome to nginx!"
- `ssh later@<droplet-ip>` logs in without a password
- `free -h` shows 2 GB swap
- Installed versions:

| Tool | Version |
| --- | --- |
| git | 2.43.0 |
| nginx | 1.24.0 |
| Node | 26.15.0 |
| Docker | 29.10.2 |
| Docker Compose | 5.8.1 |

## Notes for deployment (#306)

- **Port 80:** the nginx installed here and the Docker `web` container (#322) both want port 80. Only one can run. If we deploy with Docker, stop nginx first with `sudo systemctl disable --now nginx`.
- **Memory:** 512 MB is enough to run the app, but building it on the Droplet may run out of memory even with swap. If `npm install`, `npm run build` or `docker compose up --build` gets "Killed", build in GitHub Actions or on a laptop and only run the result on the Droplet.
- **Firewall and Docker:** Docker publishes ports past `ufw`. Only publish port 80 in `compose.yaml`; never publish the API's port 3000.
- **Atlas:** the Droplet's IP has to be added to Atlas network access (#307).

## What this spike did not do

- The app is not deployed and no repo is cloned on the Droplet. That is #306.
- The test page is plain HTTP. There is no domain or HTTPS certificate.
- The reverse proxy to the back end is not configured. #306 uses the nginx config from #323, or the `web` container from #322.