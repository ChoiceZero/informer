---
description: Run Informer with Docker or Node, choose a password and put HTTPS in front.
sidebar_position: 1
---
# Install

Informer needs no database. It keeps everything in one data folder.

## Start it

{% tabs %}
{% tab title="Docker" %}
The image runs on x64 and ARM64.

```sh
install -m 600 /dev/null .env  # only you can read it
echo "INFORMER_PASSWORD=$(openssl rand -base64 24)" > .env
docker run -d --name informer --restart unless-stopped \
  -p 127.0.0.1:4600:4600 -v informer-data:/data --env-file .env \
  ghcr.io/choicezero/informer:latest
```

The password is now in `.env`. `latest` is the newest release and `nightly` the newest prerelease.
{% endtab %}
{% tab title="Release archive" %}
Needs Node 22.12 or newer and git 2.41 or newer. Download the `.tar.gz` from the [releases](https://github.com/ChoiceZero/informer/releases), unpack it, and run this in its folder:

```sh
INFORMER_DATA=~/informer-data node server/index.js
```

Keep the data folder outside the unpacked one, so the next version finds it.
{% endtab %}
{% tab title="Source code" %}
Needs Node 22.12 or newer and git 2.41 or newer.

```sh
git clone https://github.com/ChoiceZero/informer.git
cd informer
npm install
npm start
```
{% endtab %}
{% endtabs %}

Open `http://127.0.0.1:4600`. With a password, type your name and the password to sign in as an admin. Without one, Informer only answers on this machine.

## Put it on the internet

Informer listens on `127.0.0.1:4600`. Start it with a password, since without one it refuses requests for any other address. Then put a proxy that handles HTTPS in front, for example Caddy:

```txt title="Caddyfile"
docs.example.com {
  reverse_proxy 127.0.0.1:4600
}
```

> [!WARNING]
> Run one Informer per data folder. Two at once can overwrite each other's changes.

## Settings of the server

| Variable | Default | Use |
| --- | --- | --- |
| `INFORMER_PASSWORD` | none | Password of the admins, 12 characters or more. Required when `HOST` is not local. |
| `INFORMER_DATA` | `./data` | Where documents and tokens are stored |
| `HOST` | `127.0.0.1` | Address to listen on |
| `PORT` | `4600` | Port to listen on |
| `INFORMER_PROXIES` | `0` | How many proxies stand in front. Needed to limit agents and wrong passwords by network address, as the proxy hides the real one: set `1` for the setup above. Left at `0`, everybody behind the proxy counts as one visitor, so wrong passwords from one person can lock out all for 15 minutes. |

The Docker image sets `INFORMER_DATA`, `HOST` and `PORT` itself.

## Check a download

GitHub signs where the image and the archive of a release were built. With the [GitHub CLI](https://cli.github.com):

```sh
gh attestation verify oci://ghcr.io/choicezero/informer:latest --repo ChoiceZero/informer
gh attestation verify informer-*.tar.gz --repo ChoiceZero/informer
```

## Update

Pull the newer image and start the container again with the same volume, or unpack the newer archive and point `INFORMER_DATA` at the same folder. **Settings**, **Site** can check for new versions once a day. This is off until you turn it on.
