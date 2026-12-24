"""Read standard Azure metrics only. No requests, IPs or billing details in logs."""
import datetime as dt
import json
import subprocess
import sys


def az(*args):
    out = subprocess.check_output(['az', *args, '--only-show-errors', '-o', 'json'], timeout=90)
    return json.loads(out or 'null')


now = dt.datetime.now(dt.timezone.utc).replace(microsecond=0)
start = (now.date() - dt.timedelta(days=30)).isoformat() + 'T00:00:00Z'
profile = az('resource', 'show', '--resource-type', 'Microsoft.Cdn/profiles', '-g', 'rg-arcade-edge',
             '-n', 'khoit-arcade-edge', '--query', 'id')
result = az('monitor', 'metrics', 'list', '--resource', profile, '--metric', 'ResponseSize', 'RequestCount', 'RequestSize',
            '--interval', 'PT1H', '--aggregation', 'Total', '--start-time', start, '--end-time', now.strftime('%Y-%m-%dT%H:%M:%SZ'))
days = {}
for metric in result['value']:
    name = metric['name']['value']
    assert name in {'ResponseSize', 'RequestCount', 'RequestSize'}
    for series in metric['timeseries']:
        for point in series['data']:
            if point.get('total') is not None:
                row = days.setdefault(point['timeStamp'][:10], {})
                row[name] = row.get(name, 0) + point['total']
assert days and any('ResponseSize' in d and 'RequestCount' in d for d in days.values())
record = dict(PartitionKey='snapshot', RowKey='edge', updated=now.isoformat(), payload=json.dumps(days, separators=(',', ':')))
if '--check' not in sys.argv:
    from azure.data.tables import TableClient
    from azure.identity import AzureCliCredential
    table = TableClient('https://khoitarcadestats.table.core.windows.net', 'ArcadeTraffic', credential=AzureCliCredential())
    table.upsert_entity(record)
    assert table.get_entity('snapshot', 'edge')['payload'] == record['payload']
print('Verified aggregated metrics:', len(days), 'UTC dates')
