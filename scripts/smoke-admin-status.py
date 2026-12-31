from contextlib import closing
from importlib.util import spec_from_file_location, module_from_spec
from pathlib import Path
spec=spec_from_file_location('smoke_roles',Path('scripts/smoke-roles.py'))
roles=module_from_spec(spec);spec.loader.exec_module(roles)

with closing(roles.client('deployment-smoke@example.invalid','CIT-split-test-password-123!')) as owner:
    a=roles.create(owner,'admin'); b=roles.create(owner,'admin')
    try:
        with closing(roles.client(a['email'])) as first, closing(roles.client(b['email'])) as second:
            listing=owner.get('/api/admin/permissions').json()['admins']
            row=next(x for x in listing if x['id']==a['id'])
            path='/api/admin/permissions'
            payload={'id':a['id'],'disabled':True,'version':row['session_version']}
            changed=owner.patch(path,json=payload,headers=roles.HEADERS)
            assert changed.status_code==200,(changed.status_code,changed.text)
            assert not (first.get('/api/auth/session').json() or {}).get('user')
            assert first.get('/api/user/modules').status_code==401
            assert second.get('/api/user/modules').status_code==200
            assert second.patch(path,json=payload,headers=roles.HEADERS).status_code==403
            row=next(x for x in owner.get(path).json()['admins'] if x['id']==a['id'])
            assert row['account_disabled']==1
            payload.update(disabled=False,version=row['session_version'])
            assert owner.patch(path,json=payload,headers=roles.HEADERS).status_code==200
            assert first.get('/api/user/modules').status_code==401
            with closing(roles.client(a['email'])) as fresh:
                assert fresh.get('/api/user/modules').status_code==200
    finally:
        for account in (a,b):
            owner.delete('/api/admin/users/'+account['id'],headers=roles.HEADERS)
print('PASS Admin disable, immediate session revocation, other Admin unaffected, and fresh sign-in after re-enable')
