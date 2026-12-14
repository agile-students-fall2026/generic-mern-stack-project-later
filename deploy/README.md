# Later on an Ubuntu Droplet

Use this fallback when the Docker images are unavailable. Run only one web server on port 80.
Start with the team's Droplet, a non-root user named `later`, the reviewed checkout at
`/srv/later`, nginx, and the project's Node version installed at `/usr/bin/node`.
Keep port 3000 private in the firewall. Allow nginx to traverse the checkout and read only the public build.

With Aleena, configure Atlas network access and the Google key restrictions for the server and browser.
Place the private API settings in `back-end/.env`, readable only by the service user.
Use only public browser values in `front-end/.env`. Set `VITE_API_URL` to the public site origin
including the scheme, without a trailing slash or /api. Rebuild after changing front-end settings.

As the later user, from the repository root:

```sh
(cd back-end && npm install --omit=dev)
(cd front-end && npm install && npm run build)
```

As an administrator, keep a backup of the existing nginx site outside sites-enabled.
Replace the default test site with this configuration only on the dedicated Later host.
If TLS is already configured, retain the existing certificate and server directives and
copy the root and locations into that site instead.

```sh
sudo install -m 644 deploy/later-api.service /etc/systemd/system/later-api.service
sudo systemctl daemon-reload
sudo systemctl enable later-api nginx
sudo systemctl restart later-api
curl -fsS --retry 5 --retry-connrefused http://127.0.0.1:3000/api/config
sudo install -m 644 deploy/later.conf /etc/nginx/sites-available/later
sudo ln -sfn /etc/nginx/sites-available/later /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

Stop on any error. Restore the previous site if validation fails. Check service output with
`sudo journalctl -u later-api -n 30` and keep secrets out of shared logs.

Run `node deploy/check.mjs https://YOUR-HOST` with the actual public origin from another machine.
On a phone, sign in, check map pins, reload a saved city and paste a place link to verify the lookup.
Repeat after a coordinated reboot. Share the verified URL with the team for the README.
