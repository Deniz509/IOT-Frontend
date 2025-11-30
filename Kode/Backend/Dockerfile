FROM eclipse-mosquitto:2.0.18

USER root

# Ship default configs so the container works without bind mounts.
COPY ./config/ /mosquitto/config/

# Add lightweight entrypoint that reads MOSQUITTO_CONFIG_FILE.
COPY ./scripts/start.sh /usr/local/bin/start-broker.sh

RUN chmod +x /usr/local/bin/start-broker.sh \
    && mkdir -p /mosquitto/data \
    && chown -R mosquitto:mosquitto /mosquitto/config /mosquitto/data

USER mosquitto

EXPOSE 1883 1884

ENTRYPOINT ["/usr/local/bin/start-broker.sh"]
