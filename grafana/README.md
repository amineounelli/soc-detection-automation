# Grafana (on MANAGER, port 3000)

Optional dashboards that read Splunk through the Infinity data source plugin. Reachable from Windows at http://127.0.0.1:3000 through the Lab-NAT port forward.

## Install (needs the Lab-NAT adapter)

```bash
sudo apt-get install -y apt-transport-https gpg wget
sudo mkdir -p /etc/apt/keyrings
wget -q -O - https://apt.grafana.com/gpg.key | gpg --dearmor | sudo tee /etc/apt/keyrings/grafana.gpg > /dev/null
echo "deb [signed-by=/etc/apt/keyrings/grafana.gpg] https://apt.grafana.com stable main" | sudo tee /etc/apt/sources.list.d/grafana.list
sudo apt-get update && sudo apt-get install -y grafana
sudo grafana-cli plugins install yesoreyeram-infinity-datasource
sudo systemctl enable --now grafana-server && sudo systemctl restart grafana-server
```

First login `admin` / `admin`, then set a new password (the default must not stay).

## Data source: `Splunk` (type Infinity)

| Setting | Value |
|---|---|
| Authentication | Basic authentication, user `admin`, the Splunk admin password |
| Allowed hosts | `https://127.0.0.1:8089` |
| Skip TLS Certificate Validation | ON (Splunk uses a self-signed certificate) |

"Save & test" warns that no health-check URL is set. That is fine.

## Panel template (every panel uses the same shape)

| Field | Value |
|---|---|
| Type / Parser / Source / Format | `JSON` / `JSONata` / `URL` / `Table` |
| Method / URL | `POST` / `https://127.0.0.1:8089/services/search/jobs` |
| Body type | `x-www-form-urlencoded` |
| Body keys | `search` (see below), `exec_mode=oneshot`, `output_mode=json`, `earliest_time=-24h` |
| Parsing options -> Rows/Root | `results` |
| Dashboard time range | Last 24 hours |

`JSONata` and `JQ` are the two backend parsers in the dropdown (there is no option literally called "Backend"). Type a plain `|` in the `search` value.

## Panels

| Panel | `search` value | Columns (selector -> format) | Visualization |
|---|---|---|---|
| Suricata alerts by signature (built, working) | `search index=suricata event_type=alert \| stats count by alert.signature \| rename alert.signature as signature` | `signature` String, `count` Number | Pie chart or Table |
| Events per index | `\| tstats count where index=suricata OR index=zeek OR index=wazuh OR index=soc_automation by index` | `index` String, `count` Number | Table |
| VirusTotal verdicts | `search index=soc_automation \| stats count by verdict` | `verdict` String, `count` Number | Pie chart |
| Suricata events over time | `search index=suricata \| timechart span=5m count` | `_time` as `time` Time, `count` Number | Time series |

(In the Markdown table above `\|` is only table escaping. In Grafana type a single `|`.) For the `tstats` search, the value starts with `|` and has no leading `search` word.

Status: the first panel was built and shows data. The other three were specified but not confirmed in this lab at the time of writing.

## Gotchas

- "Data is missing a time field": a table result was drawn as a Time series. Switch to Table, or set the time column's format to Time.
- A dashboard stays "New dashboard" and is missing from the list until you click Save and name it.
- After building, export each dashboard (Dashboard -> Export -> Export as JSON) and save it in this folder.
