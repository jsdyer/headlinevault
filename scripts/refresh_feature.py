"""Index issue dates and links while keeping scans and transcription at UBC."""
from feature_io import refresh
from datetime import date
import json
from urllib.parse import quote

def collect(get,c):
    rows=[]
    for code,town,file in c['papers']:
        uri='https://oc-index.library.ubc.ca/collections/'+code
        data=json.loads(get(file,uri+'/items?limit=10000').read_bytes())['data']
        inventory=json.loads(get(code+'-count.json',uri).read_bytes())['data']['items']
        if len(data)!=inventory or len({r['_id'] for r in data})!=inventory:raise ValueError('Incomplete UBC collection '+code)
        for r in data:
            day=r['ubc_date_sort'].split()[0];date.fromisoformat(day)
            rows.append([r['title'],town,day,day[5:],day[:3]+'0s','https://open.library.ubc.ca/collections/bcnewspapers/'+code+'/items/'+quote(r['_id'])])
    days=[r[2] for r in rows]
    return sorted(rows,key=lambda r:r[2],reverse=True), 'Digitized issues '+min(days)+' to '+max(days)
if __name__=='__main__':refresh(collect)
