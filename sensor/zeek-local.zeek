## Appended to /opt/zeek/share/zeek/site/local.zeek
@load policy/tuning/json-logs
@load policy/frameworks/files/hash-all-files
@load protocols/ssh/detect-bruteforcing
redef ignore_checksums = T;
