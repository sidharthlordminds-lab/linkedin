"""Exercise individual Admin authorization in the isolated CIT split fixture."""
from contextlib import closing
from importlib.util import spec_from_file_location, module_from_spec
from pathlib import Path
import hashlib
import json
import subprocess
import uuid
import httpx
spec=spec_from_file_location("role_smoke",Path(__file__).with_name("smoke-roles.py"))
roles=module_from_spec(spec);spec.loader.exec_module(roles)
HEADERS=roles.HEADERS

def put(owner,account,rights,revision=None,reset=False):
    if revision is None: revision=int(owner.get('/api/admin/permissions',params={'id':account['id']}).json()['admin']['revision'])
    return owner.put('/api/admin/permissions',json={'id':account['id'],'revision':revision,'permissions':rights,'reset':reset},headers=HEADERS)

def main():
    roles.split.main()
    with closing(roles.client('deployment-smoke@example.invalid','CIT-split-test-password-123!')) as owner:
        a=roles.create(owner,'admin'); b=roles.create(owner,'admin'); user=roles.create(owner,'user')
        try:
            data=owner.get('/api/admin/permissions',params={'id':a['id']}).json()
            assert data['inherited'] is True
            rights=data['permissions']
            rights['content']={'visible':True,'edit':False}
            rights['ai']={'visible':False,'edit':False}
            rights['discovery']={'visible':True,'edit':False}
            rights['user_management']={'visible':True,'edit':False}
            assert put(owner,a,rights).status_code == 200
            assert put(owner,a,rights,revision=0).status_code == 409
            assert owner.get('/api/admin/permissions',params={'id':a['id']}).json()['audit']
            with closing(roles.client(a['email'])) as ca, closing(roles.client(b['email'])) as cb:
                assert ca.get('/api/posts').status_code == 200
                assert ca.post('/api/posts',json={'content':'Must not save','status':'draft'},headers=HEADERS).status_code == 403
                assert ca.get('/api/user/modules').json()['permissions']['content'] == {'visible':True,'edit':False}
                allowed=cb.post('/api/posts',json={'content':'Individual permissions test. Never publish.','status':'draft'},headers=HEADERS)
                assert allowed.status_code in (200,201),(allowed.status_code,allowed.text)
                assert ca.post('/api/ai/generate-image',json={},headers=HEADERS).status_code == 403
                assert ca.put('/api/user/settings',json={'aiProvider':'openai','autoLikeAfterPublish':False},headers=HEADERS).status_code == 403
                assert ca.get('/api/companies').status_code == 200
                assert ca.get('/api/discover/providers').status_code == 200
                assert ca.post('/api/discover/run',json={},headers=HEADERS).status_code == 403
                assert ca.post('/api/profile/run',json={},headers=HEADERS).status_code == 403
                assert ca.get('/api/admin/users').status_code == 200
                assert ca.post('/api/admin/users',json={},headers=HEADERS).status_code == 403
                assert ca.put('/api/admin/permissions',json={'id':a['id'],'revision':1,'permissions':rights},headers=HEADERS).status_code == 403
                assert ca.get('/api/admin/permissions').status_code == 403
                assert put(owner,{'id':owner.get('/api/auth/session').json()['user']['id']},rights,revision=0).status_code == 400
                assert put(owner,user,rights,revision=0).status_code == 400
                malformed=dict(rights);malformed['extra']={'visible':True,'edit':True}
                assert put(owner,a,malformed).status_code == 400
                # API keys and MCP retain the account's individual permissions.
                key='lg_live_'+uuid.uuid4().hex
                hashed=hashlib.sha256(key.encode()).hexdigest()
                sql="const {createClient}=require('@libsql/client');(async()=>{const d=createClient({url:'http://linkedgrow-db:8080'});await d.execute({sql:'INSERT INTO api_keys(id,user_id,name,key_hash,key_prefix) VALUES(?,?,?,?,?)',args:"+json.dumps([str(uuid.uuid4()),a['id'],'Permission fixture',hashed,key[:12]])+"});})();"
                subprocess.run(roles.split.COMPOSE+['exec','-T','frontend','node','-e',sql],check=True)
                with httpx.Client(transport=roles.split.LocalFrontend(),base_url='https://cit.example.com',headers={**HEADERS,'Authorization':'Bearer '+key},timeout=60) as api:
                    assert api.get('/api/v1/posts').status_code == 200
                    assert api.post('/api/v1/posts',json={'content':'Must not save'}).status_code == 403
                    read=api.post('/api/mcp',json={'jsonrpc':'2.0','id':1,'method':'tools/call','params':{'name':'list_posts','arguments':{}}}).json()
                    assert 'result' in read,read
                    write=api.post('/api/mcp',json={'jsonrpc':'2.0','id':2,'method':'tools/call','params':{'name':'save_post','arguments':{'content':'Must not save'}}}).json()
                    assert 'error' in write,write
                rights['ai']={'visible':True,'edit':True}
                assert put(owner,a,rights).status_code == 200
                assert ca.put('/api/user/settings',json={'aiProvider':'openai','autoLikeAfterPublish':False},headers=HEADERS).status_code == 403
                rights['content']={'visible':False,'edit':True}
                assert put(owner,a,rights).status_code == 200
                saved=owner.get('/api/admin/permissions',params={'id':a['id']}).json()
                assert saved['permissions']['content'] == {'visible':True,'edit':True}
                assert ca.post('/api/posts',json={'content':'Restored edit. Never publish.','status':'draft'},headers=HEADERS).status_code in (200,201)
                rights['content']={'visible':False,'edit':False}
                assert put(owner,a,rights).status_code == 200
                assert ca.get('/api/posts').status_code == 403
                assert ca.get('/api/user/profile').status_code == 200
                rights['linkedin']={'visible':True,'edit':False}
                rights['content']={'visible':True,'edit':True}
                assert put(owner,a,rights).status_code == 200
                assert ca.get('/api/user/modules').json()['permissions']['content']['edit'] is False
                assert ca.post('/api/posts',json={'content':'Parent denies write'},headers=HEADERS).status_code == 403
                denied={key:{'visible':False,'edit':False} for key in rights}
                assert put(owner,a,denied).status_code == 200
                assert ca.get('/api/posts').status_code == 403
                assert ca.get('/api/admin/users').status_code == 403
                assert ca.get('/api/user/profile').status_code == 200
                assert put(owner,a,rights,reset=True).status_code == 200
                assert owner.get('/api/admin/permissions',params={'id':a['id']}).json()['inherited'] is True
                assert ca.get('/api/user/modules').json()['permissions']['content']['edit'] is True
            with closing(roles.client(user['email'])) as cu:
                assert cu.get('/api/admin/permissions').status_code == 403
        finally:
            for account in [a,b,user]:
                response=owner.delete('/api/admin/users/'+account['id'],headers=HEADERS)
                assert response.status_code == 200,(response.status_code,response.text)
    print('PASS: separate Admin permissions, read-only GET vs write denial, CRM, AI, User management, stale revision protection, parent caps, immediate permission changes, reset, API keys and MCP. No LinkedIn worker or publishing.')

if __name__=='__main__':main()
