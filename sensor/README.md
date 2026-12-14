# Sensor (soc-sensor / SOMDE-NiDS)

| File | Deploy to |
|------|-----------|
| `monitor-if.service` | `/etc/systemd/system/monitor-if.service` |
| `suricata-local.rules` | `/etc/suricata/rules/local.rules` |
| `zeek-node.cfg` | `/opt/zeek/etc/node.cfg` |
| `zeek-networks.cfg` | `/opt/zeek/etc/networks.cfg` |
| `zeek-local.zeek` | append to `/opt/zeek/share/zeek/site/local.zeek` |
| `uf-outputs.conf`, `uf-inputs.conf` | `/opt/splunkforwarder/etc/system/local/` |

## Edits to `/etc/suricata/suricata.yaml` (done with sed, not shipped as a file)

- `HOME_NET: "[10.10.10.20/32,10.10.20.0/24]"`
- `af-packet:` first `- interface:` set to `enp0s9`
- add `  - /etc/suricata/rules/local.rules` under `rule-files:` (exactly once)

Validate with `sudo suricata -T -c /etc/suricata/suricata.yaml`, then `sudo systemctl enable --now suricata`.

## Zeek

`sudo /opt/zeek/bin/zeekctl deploy`, plus a root cron entry: `*/5 * * * * /opt/zeek/bin/zeekctl cron`.

## Checks

- `ip -d link show enp0s9 | grep PROMISC`
- `sudo /opt/zeek/bin/zeekctl status` shows `running`
- `splunk list forward-server` shows `10.10.20.40:9997` under Active forwards
- Splunk: `index=suricata OR index=zeek | stats count by index` shows both
