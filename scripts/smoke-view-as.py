from contextlib import closing
from importlib.util import spec_from_file_location,module_from_spec
from pathlib import Path
spec=spec_from_file_location('roles',Path('scripts/smoke-roles.py'))
roles=module_from_spec(spec);spec.loader.exec_module(roles)
with closing(roles.client('deployment-smoke@example.invalid','CIT-split-test-password-123!')) as owner:
    admin=roles.create(owner,'admin'); user=roles.create(owner,'user')
    try:
        accounts=owner.get('/api/admin/view-as').json()['accounts']
        assert {admin['id'],user['id']}.issubset({a['id'] for a in accounts})
        with closing(roles.client(admin['email'])) as normal_admin:
            assert normal_admin.get('/api/admin/view-as').status_code==403
            assert normal_admin.post('/api/admin/view-as',json={'id':user['id']},headers=roles.HEADERS).status_code==403
        changed=owner.post('/api/admin/view-as',json={'id':user['id']},headers=roles.HEADERS)
        assert changed.status_code==200,(changed.status_code,changed.text)
        session=owner.get('/api/auth/session').json()['user']
        assert session['id']==user['id'] and session['role']=='user' and session['viewAsActorId']
        assert owner.get('/api/admin/permissions').status_code==403
        assert owner.post('/api/posts',json={'content':'must not publish'},headers=roles.HEADERS).status_code==403
        core_write=owner.post('/api/companies/enrich-osm',json={},headers=roles.HEADERS)
        assert core_write.status_code in (401,403),(core_write.status_code,core_write.text[:300])
        permissions=owner.get('/api/user/modules').json()
        assert not any(item.get('edit') for item in permissions.get('permissions',{}).values()),permissions
        assert owner.get('/api/admin/view-as').status_code==200
        changed=owner.post('/api/admin/view-as',json={'id':admin['id']},headers=roles.HEADERS)
        assert changed.status_code==200,(changed.status_code,changed.text)
        session=owner.get('/api/auth/session').json()['user']
        assert session['id']==admin['id'] and session['role']=='admin' and session['viewAsActorId']
        assert owner.post('/api/admin/users',json={},headers=roles.HEADERS).status_code==403
        restored=owner.post('/api/admin/view-as',json={'id':None},headers=roles.HEADERS)
        assert restored.status_code==200,(restored.status_code,restored.text)
        assert owner.get('/api/auth/session').json()['user']['role']=='super_admin'
        assert owner.get('/api/admin/permissions').status_code==200
    finally:
        if owner.get('/api/auth/session').json().get('user',{}).get('viewAsActorId'):
            owner.post('/api/admin/view-as',json={'id':None},headers=roles.HEADERS)
        for account in (admin,user):owner.delete('/api/admin/users/'+account['id'],headers=roles.HEADERS)
print('PASS Super Admin view-as Admin/User, read-only enforcement, return, and Admin restriction')
