FROM ghcr.io/lavalink-devs/lavalink:4.3.0-alpine

USER root

# Use the upstream YouTube plugin snapshot that addresses the login-required
# failures reported with the 1.18.x release line.
ADD --chmod=644 https://maven.lavalink.dev/snapshots/dev/lavalink/youtube/youtube-plugin/f45bbb7aebfcbc1c553769e04af6cd43afa8b7c3/youtube-plugin-f45bbb7aebfcbc1c553769e04af6cd43afa8b7c3.jar /opt/Lavalink/plugins/youtube-plugin-f45bbb7aebfcbc1c553769e04af6cd43afa8b7c3.jar

COPY application.yml /opt/Lavalink/application.yml
COPY railway-entrypoint.sh /usr/local/bin/railway-entrypoint.sh

RUN chmod 0755 /opt/Lavalink/plugins \
    && chmod 0644 /opt/Lavalink/application.yml /opt/Lavalink/plugins/*.jar \
    && chmod 0755 /usr/local/bin/railway-entrypoint.sh

USER lavalink
WORKDIR /opt/Lavalink

ENTRYPOINT ["/usr/local/bin/railway-entrypoint.sh"]
