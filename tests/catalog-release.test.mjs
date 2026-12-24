import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

test('catalog publishes versioned assets before pages; only immutable URLs cache',()=>{
  const result=execFileSync('python3',['-B','-c',`
import tools.publish_catalog as c
rev='a'*40
assert c.policy('catalog-assets/'+rev+'/covers/test.webp',rev).endswith('immutable')
for f in ['index.html','deadvan/index.html','build.txt','arcade.js','clips/test.mp4']:
    assert c.policy(f,rev)=='no-cache'
for f in ['admin/index.html','api/report','staticwebapp.config.json','catalog-assets/../file.js','catalog-assets/'+'b'*40+'/file.js','builds.json']:
    try: c.policy(f,rev)
    except ValueError: continue
    raise AssertionError(f)
assert c.priority('catalog-assets/'+rev+'/style.css') < c.priority('style.css') < c.priority('deadvan/index.html') < c.priority('index.html') < c.priority('build.txt')
print('ok')`],{encoding:'utf8'});
  assert.equal(result.trim(),'ok');
});

test('only main can publish, using a catalog identity rather than a storage key',()=>{
  const y=readFileSync('.github/workflows/deploy.yml','utf8');
  assert.match(y,/node tools\/package-public.mjs/);
  assert.match(y,/id-token: write/);
  assert.match(y,/vars.ARCADE_BLOB_CLIENT_ID/);
  assert.match(y,/if: github.ref == 'refs\/heads\/main'\s+run: python3 tools\/publish_catalog.py/);
  assert.doesNotMatch(y,/storage-account-key|account-key|connection-string/);
});

test('the service no longer deploys the public catalog; verification targets both origins',()=>{
  const flow=readFileSync('.github/workflows/deploy.yml','utf8');
  assert.match(flow,/app_location: catalog-service/);
  assert.doesNotMatch(flow,/app_location: dist/);
  assert.match(flow,/api_location: api/);
  const verify=readFileSync('tools/verify.mjs','utf8');
  for(const value of ['catalog-blob','catalog-service','api/report','catalog-assets/','catalog-services'])assert.ok(verify.includes(value));
});
