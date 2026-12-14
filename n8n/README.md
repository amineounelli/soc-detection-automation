# n8n workflow: Splunk alert -> VirusTotal -> verdict -> Splunk HEC

Workflow name: `SOC Alert Enrichment`. n8n runs in Docker on MANAGER (`siem/docker-compose.yml`) at http://127.0.0.1:5678.

`workflow.json` is **hand-generated from the settings below and has not been tested as an import**. Once your own workflow works, replace it with a real export (workflow menu `...` -> Download). Exports contain credential names only, never keys. Check before committing.

## Credentials (Header Auth, create from inside the node: Authentication -> Generic Credential Type -> Header Auth -> Create new credential)

| Credential title | Name | Value |
|---|---|---|
| `VirusTotal` | `x-apikey` | your VirusTotal API key |
| `Splunk HEC` | `Authorization` | `Splunk <token>` (word `Splunk`, one space, then the token from `~/hec_token.txt`) |

## Nodes (chain in this order, then set the workflow Active / Publish)

| # | Node | Settings |
|---|------|----------|
| 1 | Webhook | POST, path `soc-alert`, Respond Immediately |
| 2 | Code `Extract IOC` | `node2-extract-ioc.js` |
| 3 | HTTP Request `VirusTotal` | GET, Header Auth `VirusTotal`, Options -> Response -> Never Error ON, URL expression below |
| 4 | Code `Build Summary` | `node4-build-summary.js` |
| 5 | HTTP Request `Splunk HEC` | POST `https://host.docker.internal:8088/services/collector/event`, Header Auth `Splunk HEC`, Send Body ON, JSON, Ignore SSL Issues ON, JSON body below |

Node 3 URL (expression):

```
https://www.virustotal.com/api/v3/{{ $json.type === 'file' ? 'files/' : 'ip_addresses/' }}{{ $json.indicator }}
```

Node 5 JSON body (expression):

```
{{ { event: { search_name: $json.search_name, indicator: $json.indicator, vt_stats: $json.vt_stats, verdict: $json.verdict, summary: $json.summary }, sourcetype: 'n8n:enrichment', index: 'soc_automation' } }}
```

## Smoke test (passed: 65 malicious detections for the EICAR hash)

```bash
curl -s -X POST http://127.0.0.1:5678/webhook/soc-alert -H 'Content-Type: application/json' \
 -d '{"search_name":"smoke-test","result":{"sha256":"275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f"}}'
```

Then in Splunk (wait about 20 s): `index=soc_automation | table _time summary verdict`. Expected: `malicious`.

## Errors

- 401/403 on VirusTotal: wrong API key.
- ECONNREFUSED/ENOTFOUND on Splunk HEC: `extra_hosts` missing in the compose file.
- 400 from HEC: wrong token, or index `soc_automation` does not exist.
