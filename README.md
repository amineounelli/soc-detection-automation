# SOC Detection & Automation Lab

A four-VM, segmented SOC lab built in VirtualBox. Network and host detections are centralised in Splunk, and high-severity alerts trigger an n8n workflow that enriches indicators with VirusTotal and writes a verdict back to Splunk.

> Isolated lab for learning and portfolio purposes. All attacks run only against VMs I own.

## Architecture

```
                      NET-ATTACK 10.10.10.0/24                 NET-SOC 10.10.20.0/24
  +-----------+        +------------------+                 +--------------------+
  |   KALI    |--eth1--|   CIBLE (target) |--enp0s9---------|  MANAGER (SIEM)    |
  | attacker  |        |  Apache/SSH/FTP  |                 |  Splunk, Wazuh mgr |
  | .10.10.10 |        |  nftables, Wazuh |                 |  n8n, Grafana      |
  +-----------+        |  agent  .10/.20  |                 |  .20.40            |
        |              +------------------+                 +----------^---------+
        |  mirrored traffic                                           |
        |       +-----------------------------+   Splunk UF :9997     |
        +-------| SOMDE-NiDS (sensor)         |-----------------------+
                | enp0s9 promisc, no IP       |   enp0s8 .20.30
                | Suricata + Zeek + UF        |
                +-----------------------------+

  Flow: Splunk saved search -> webhook -> n8n -> VirusTotal -> verdict -> Splunk HEC (index soc_automation)
  Dashboards: Grafana (Infinity plugin) queries the Splunk REST API on :8089
  All VMs also have a Lab-NAT adapter (10.0.2.0/24) for package installs; it is detached after setup.
```

| VM | Hostname | Role | Addresses |
|----|----------|------|-----------|
| MANAGER VM | soc-siem | Splunk Enterprise, Wazuh Manager, n8n, Grafana | 10.10.20.40 |
| CIBLE | target-srv | Apache, OpenSSH, vsftpd, nftables, Wazuh agent | 10.10.10.20, 10.10.20.20 |
| SOMDE-NiDS | soc-sensor | Suricata, Zeek, Splunk Universal Forwarder | 10.10.20.30, monitor port without IP |
| KALI | kali-attacker | nmap, nikto, hydra, curl | 10.10.10.10 |

## What it does

- **Network detection:** Suricata with 5 custom rules (all priority 2), plus Zeek (conn, http, ssh, files with SHA-256 hashes, notices).
- **Host detection:** Wazuh agent with real-time file-integrity monitoring on `/etc` and `/var/www/html`, and Apache and kernel (nftables drop) log collection.
- **Host hardening:** default-deny nftables firewall with rate-limited rules and logged drops.
- **SIEM:** Splunk with dedicated indexes (`suricata`, `zeek`, `wazuh`, `soc_automation`), JSON sourcetypes and scheduled alerts.
- **Dashboards:** Grafana with the Infinity data source reads Splunk searches (see `grafana/`).
- **Automation:** n8n turns an alert into a VirusTotal lookup and a rule-based verdict (malicious, suspicious, benign or unknown), then writes it back to Splunk through HEC.

## Attack scenarios

| # | Scenario | Tool | Expected detection | MITRE ATT&CK |
|---|----------|------|--------------------|--------------|
| 1 | Port scan | `nmap -sS` | Zeek conn.log, nftables drops (no custom Suricata rule for scans) | T1046 |
| 2 | Web scan | `nikto` | Suricata sid 9000005, Wazuh Apache alerts | T1595 |
| 3 | SQL injection | `curl` UNION SELECT | Suricata sid 9000004, Wazuh web rules | T1190 |
| 4 | SSH brute force | `hydra` | Wazuh sshd failures, Zeek ssh.log, Suricata sid 9000003 (5 SYNs in 60 s) | T1110 |
| 5 | File integrity change | edit `index.html` | Wazuh syscheck (FIM) | T1565 |
| 6 | Malware file transfer | EICAR over HTTP | Suricata sid 9000006, Zeek files.log hash, n8n, VirusTotal, Splunk | T1105 |

## Repository layout

```
siem/      Splunk config files (indexes, inputs, props, savedsearches, alert_actions) and docker-compose for n8n
target/    nftables ruleset and Wazuh agent config snippet
sensor/    Suricata rules, Zeek config, Splunk UF config, monitor interface service (see sensor/README.md)
attacker/  Attack script
n8n/       Workflow node code, workflow.json and setup notes
grafana/   Data source and panel recipes
docs/      Troubleshooting notes
```

## Reproduce (short version)

1. Create three VirtualBox networks: Lab-NAT (NAT Network), NET-SOC and NET-ATTACK (internal). Set the sensor's NET-ATTACK adapter to Promiscuous Mode = Allow All. Give MANAGER a 40 GB disk (Splunk, Wazuh and Docker do not fit in ~14 GB).
2. Install Splunk Enterprise, Wazuh Manager and Docker on MANAGER; Apache/SSH/vsftpd and the Wazuh agent on CIBLE; Suricata, Zeek and the Splunk UF on SOMDE-NiDS. On MANAGER disable Wazuh Vulnerability Detection and the indexer in `ossec.conf` before the first start.
3. Copy files to the paths below. Replace `REPLACE_WITH_UUID` in `siem/splunk/inputs.conf` with your own HEC token (`uuidgen`).
4. Create the n8n workflow (see `n8n/README.md`) with your VirusTotal key stored as an n8n credential.
5. Run `attacker/run-attacks.sh` (or `quick`) and the verification searches below.

| Repo file | Target path |
|---|---|
| `siem/splunk/indexes.conf`, `inputs.conf`, `props.conf`, `alert_actions.conf` | `/opt/splunk/etc/system/local/` on MANAGER |
| `siem/splunk/savedsearches.conf` | `/opt/splunk/etc/apps/search/local/` on MANAGER (not system/local) |
| `siem/docker-compose.yml` | `/opt/soc-automation/` on MANAGER |
| `target/nftables.conf` | `/etc/nftables.conf` on CIBLE |
| `target/ossec-agent-snippet.xml` | append to `/var/ossec/etc/ossec.conf` on CIBLE |
| `sensor/*` | see `sensor/README.md` |

Verification searches in Splunk:

```
index=suricata event_type=alert | stats count by alert.signature
index=zeek source=*files.log | table _time sha256 filename
index=wazuh | stats count by rule.description
index=soc_automation | table _time summary verdict
```

## Status

Confirmed working in this lab: Splunk <- sensor ingestion (Suricata and Zeek events), Wazuh agent Active, nftables firewall, `LAB EICAR test file transfer` and ICMP alerts in Splunk, n8n -> VirusTotal -> Splunk HEC smoke test (EICAR hash `malicious`, 65 detections), Splunk scheduler running the two `SOC -` searches (after the cron/app-location fix), Grafana Suricata-alerts panel.

Not yet confirmed: the scheduled alert -> webhook -> n8n path end to end on a live attack (`index=soc_automation` was empty at last check), `index=wazuh` events in Splunk, and the other Grafana panels. Use the searches below and `docs/troubleshooting.md` to finish these.

## Limitations

- Verdicts are rule-based thresholds on VirusTotal stats. No ML or LLM is involved (a local LLM was dropped to save resources).
- No automated blocking or response. The pipeline enriches and classifies only.
- VirusTotal does not know private IPs, so only the EICAR file hash produces a real verdict. IP lookups return "unknown".
- Suricata rules for SQLi, Nikto and SSH rate are demo-grade and easy to evade.

## Ideas for next steps

Send Wazuh alerts to n8n as well, add Slack notification, add active response through the Wazuh API, and finish the remaining Grafana panels.

## Secrets

No keys or tokens are in this repo. Splunk HEC token, VirusTotal key and lab passwords are placeholders or live only in the VMs and in n8n credentials.
