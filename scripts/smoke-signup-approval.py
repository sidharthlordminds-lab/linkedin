from contextlib import closing
from importlib.util import spec_from_file_location,module_from_spec
from pathlib import Path
import uuid
import httpx
spec=spec_from_file_location('roles',Path('scripts/smoke-roles.py'))
roles=module_from_spec(spec);spec.loader.exec_module(roles)
with closing(roles.client('deployment-smoke@example.invalid','CIT-split-test-password-123!')) as owner:
    assert owner.patch('/api/setup/signups',json={'allowSignups':True},headers=roles.HEADERS).status_code==200
    email='approval-'+uuid.uuid4().hex+'@example.invalid'
    password=roles.PASSWORD
    with closing(httpx.Client(transport=roles.split.LocalFrontend(),base_url='https://cit.example.com',timeout=60,headers={'Sec-Fetch-Site':'same-origin'})) as applicant:
        result=applicant.post('/api/auth/register',json={'name':'Approval fixture','email':email,'password':password},headers=roles.HEADERS)
        assert result.status_code==200,(result.status_code,result.text)
        assert result.json()['pendingApproval'] is True
    pending=owner.get('/api/admin/approvals').json()['users']
    account=next(x for x in pending if x['email']==email)
    assert account['approval_status']=='pending'
    assert owner.get('/api/admin/approvals?count').json()['count'] >= 1
    try:
        try: roles.client(email)
        except (AssertionError,AttributeError): pass
        else: raise AssertionError('Pending user signed in')
        assert owner.patch('/api/admin/approvals',json={'id':account['id'],'status':'approved'},headers=roles.HEADERS).status_code==200
        assert all(user['id'] != account['id'] for user in owner.get('/api/admin/approvals').json()['users'])
        with closing(roles.client(email)) as approved:
            assert approved.get('/api/user/modules').status_code==200
    finally:
        owner.delete('/api/admin/users/'+account['id'],headers=roles.HEADERS)
        owner.patch('/api/setup/signups',json={'allowSignups':False},headers=roles.HEADERS)
print('PASS new signup waits for Super Admin approval and accesses CIT only after approval')
