"""Reproduce the source-derived synthetic CSV package. Python 3.10+, stdlib only."""
import argparse, csv, hashlib, json, random, re, shutil
from collections import Counter, defaultdict
from datetime import datetime, timedelta
from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

SEED = 20261104
COMMIT = '7338a4bcb1af9bcfea2201ad7daccfe2a4d569ca'
SCHEMA = {
 'customers': ['customer_id','region','risk_level'],
 'accounts': ['account_id','customer_id','account_type'],
 'transactions': ['transaction_id','account_id','transaction_time','amount','channel']}
RISKS = ['低','中','高']
CHANNELS = ['ATM','網銀','行動銀行','臨櫃']
REGIONS = ['北部','中部','南部','東部']
TYPES = ['活期存款','薪資轉帳']
MAX_AMOUNT = Decimal('9999999999999999.99')  # DECIMAL(18,2)

# This is the delivery contract, not a recursive snapshot of the output folder.
STATIC_DELIVERY_FILES = (
 'athena_queries.sql', 'generate_data.py', 'LICENSE', 'NOTICE.txt', 'README.md',
 'verification.json', '來源授權與欄位轉換.md', '資料品質報告.md', '資料字典.csv',
 'source/amlsim/accounts.csv', 'source/amlsim/cash_tx.csv',
 'source/amlsim/LICENSE', 'source/amlsim/README.md', 'source/amlsim/tx.csv',
)
DELIVERY_FILES = tuple(sorted(
 list(STATIC_DELIVERY_FILES)
 + [f'{dataset}/raw/{table}.csv'
    for dataset in ('01_sample', '02_full', '03_quality_fixture') for table in SCHEMA]
 + [f'{dataset}/expected/{name}.csv'
    for dataset in ('01_sample', '02_full', '03_quality_fixture')
    for name in ('channel_summary', 'monthly_transactions', 'risk_summary')]
 + [f'{dataset}/quality/summary.json'
    for dataset in ('01_sample', '02_full', '03_quality_fixture')]
 + [f'03_quality_fixture/quality/{table}_excluded.csv' for table in SCHEMA]
 + ['lineage/accounts_source_map.csv', 'lineage/transactions_source_map.csv', 'manifest.json']
))

def read(path):
 with path.open(encoding='utf-8-sig',newline='') as f: return list(csv.DictReader(f))

def write(path, fields, rows):
 path.parent.mkdir(parents=True,exist_ok=True)
 with path.open('w',encoding='utf-8',newline='') as f:
  w=csv.DictWriter(f,fieldnames=fields,lineterminator='\n'); w.writeheader(); w.writerows(rows)

def dump(path,value):
 path.parent.mkdir(parents=True,exist_ok=True)
 # Write bytes so JSON uses LF on every OS, regardless of text newline defaults.
 path.write_bytes((json.dumps(value,ensure_ascii=False,indent=2)+'\n').encode('utf-8'))

def write_checksums(root):
 # All contract files are required; unrelated files are never read or hashed.
 hashes = [dict(path=name,sha256=hashlib.sha256((root/name).read_bytes()).hexdigest())
           for name in DELIVERY_FILES]
 write(root/'SHA256SUMS.csv',['path','sha256'],hashes)

def cash(cents): return f'{Decimal(cents)/100:.2f}'
def average(cents,n):
 return str((Decimal(cents)/100/n).quantize(Decimal('.01'),rounding=ROUND_HALF_UP)) if n else ''

def derive(root):
 rng=random.Random(SEED)
 src=root/'source'/'amlsim'
 accounts=read(src/'accounts.csv'); out={t:[] for t in SCHEMA}; lineage=[]
 for a in accounts:
  sid=int(a['ACCOUNT_ID']); cid='C'+str(sid).zfill(4); aid='A'+str(sid).zfill(4)
  out['customers'].append(dict(customer_id=cid,region=rng.choice(REGIONS),risk_level=rng.choice(RISKS)))
  out['accounts'].append(dict(account_id=aid,customer_id=cid,account_type=rng.choice(TYPES)))
 for filename,stepfield in [('tx.csv','start'),('cash_tx.csv','RUN_DATE')]:
  for rownum,t in enumerate(read(src/filename),2):
   step=int(t[stepfield]); tid='T'+t['TXN_ID'].zfill(5)
   # Six synthetic calendar days per simulation step; no source timezone conversion.
   dt=datetime(2026,1,1,9)+(step-1)*timedelta(days=6)
   dt+=timedelta(seconds=rng.randrange(0,8*3600))
   # Re-denominate a synthetic amount; NOT a currency exchange rate.
   amount=(Decimal(t['TXN_AMOUNT_ORIG'])*100).quantize(Decimal('.01'))
   out['transactions'].append(dict(transaction_id=tid,account_id='A'+t['ACCOUNT_ID'].zfill(4),transaction_time=dt.strftime('%Y-%m-%d %H:%M:%S'),amount=str(amount),channel=rng.choice(CHANNELS)))
   lineage.append(dict(transaction_id=tid,source_file=filename,source_csv_line=rownum,source_transaction_id=t['TXN_ID'],source_account_id=t['ACCOUNT_ID'],source_amount=t['TXN_AMOUNT_ORIG'],source_step=step))
 out['transactions'].sort(key=lambda r:r['transaction_id'])
 return out,lineage

def clean_table(table,rows,parents=None):
 fields=SCHEMA[table]; key=fields[0]; unique=[]; seen={}; rejected=[]
 for line,r in enumerate(rows,2):
  signature=tuple(r.get(k,'') for k in fields)
  if signature in seen:
   rejected.append(dict(source_line=line,action='deduplicate',reasons='EXACT_DUPLICATE',original_row=json.dumps(r,ensure_ascii=False)))
  else: seen[signature]=line; unique.append((line,r))
 counts=Counter(r.get(key,'') for _,r in unique if r.get(key,''))
 good=[]
 for line,r in unique:
  reasons=[]
  if any(not r.get(k,'') or not r[k].strip() for k in fields): reasons.append('MISSING_REQUIRED_VALUE')
  if counts[r.get(key,'')]>1: reasons.append('CONFLICTING_ID')
  if table=='customers':
   if r.get('risk_level') not in RISKS: reasons.append('INVALID_RISK_LEVEL')
   if r.get('region') not in REGIONS: reasons.append('INVALID_REGION')
  elif table=='accounts':
   if r.get('account_type') not in TYPES: reasons.append('INVALID_ACCOUNT_TYPE')
   if r.get('customer_id') not in parents: reasons.append('UNKNOWN_CUSTOMER')
  else:
   if r.get('account_id') not in parents: reasons.append('UNKNOWN_ACCOUNT')
   if r.get('channel') not in CHANNELS: reasons.append('INVALID_CHANNEL')
   s=r.get('amount','')
   if not re.fullmatch(r'[0-9]+(?:\.[0-9]{1,2})?',s) or not (0 < Decimal(s) <= MAX_AMOUNT): reasons.append('INVALID_AMOUNT')
   s=r.get('transaction_time','')
   try:
    if not re.fullmatch(r'\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}',s): raise ValueError()
    datetime.strptime(s,'%Y-%m-%d %H:%M:%S')
   except ValueError: reasons.append('INVALID_DATETIME')
  if reasons: rejected.append(dict(source_line=line,action='quarantine',reasons=';'.join(reasons),original_row=json.dumps(r,ensure_ascii=False)))
  else: good.append(r)
 stats=dict(input_rows=len(rows),duplicate_rows=sum(r['action']=='deduplicate' for r in rejected),quarantined_rows=sum(r['action']=='quarantine' for r in rejected),clean_rows=len(good),reason_counts=dict(Counter(x for r in rejected for x in r['reasons'].split(';'))))
 assert stats['input_rows']==stats['duplicate_rows']+stats['quarantined_rows']+stats['clean_rows']
 assert len({r[key] for r in good})==len(good)
 return good,rejected,stats

def analyze(data):
 customers={r['customer_id']:r for r in data['customers']}; accounts={r['account_id']:r for r in data['accounts']}
 monthly=defaultdict(lambda:[0,0]); channels=defaultdict(lambda:[0,0]); risks=defaultdict(lambda:[set(),0,0])
 for r in data['transactions']:
  cents=int(Decimal(r['amount'])*100); month=r['transaction_time'][:7]; c=accounts[r['account_id']]['customer_id']; risk=customers[c]['risk_level']
  monthly[month][0]+=1; monthly[month][1]+=cents
  channels[r['channel']][0]+=1; channels[r['channel']][1]+=cents
  risks[risk][0].add(c); risks[risk][1]+=1; risks[risk][2]+=cents
 m=[dict(month=k,transaction_count=v[0],total_amount=cash(v[1])) for k,v in sorted(monthly.items())]
 c=[dict(channel=k,transaction_count=channels[k][0],total_amount=cash(channels[k][1]),average_amount=average(channels[k][1],channels[k][0])) for k in CHANNELS if k in channels]
 r=[dict(risk_level=k,active_customer_count=len(risks[k][0]),transaction_count=risks[k][1],average_amount=average(risks[k][2],risks[k][1])) for k in RISKS if k in risks]
 return m,c,r

def emit(root,name,raw):
 base=root/name; clean={}; stats={}
 for t in SCHEMA:
  write(base/'raw'/f'{t}.csv',SCHEMA[t],raw[t])
  parents=None if t=='customers' else {r['customer_id' if t=='accounts' else 'account_id'] for r in clean['customers' if t=='accounts' else 'accounts']}
  clean[t],rejected,stats[t]=clean_table(t,raw[t],parents)
  write(base/'clean'/f'{t}.csv',SCHEMA[t],clean[t])
  write(base/'quality'/f'{t}_excluded.csv',['source_line','action','reasons','original_row'],rejected)
 m,c,r=analyze(clean)
 for filename,fields,rows in [('monthly_transactions.csv',['month','transaction_count','total_amount'],m),('channel_summary.csv',['channel','transaction_count','total_amount','average_amount'],c),('risk_summary.csv',['risk_level','active_customer_count','transaction_count','average_amount'],r)]: write(base/'expected'/filename,fields,rows)
 cents=sum(int(Decimal(t['amount'])*100) for t in clean['transactions'])
 summary=dict(dataset=name,seed=SEED,timezone='Asia/Taipei',currency='TWD',synthetic=True,risk_level_is_simulated=True,quality=stats,clean_transaction_count=len(clean['transactions']),clean_transaction_total_amount=cash(cents),active_customer_count=len({a['customer_id'] for a in clean['accounts'] if a['account_id'] in {t['account_id'] for t in clean['transactions']}}))
 dump(base/'quality'/'summary.json',summary)
 # Independent SQL reconciliation in SQLite, using integer cents to avoid float error.
 import sqlite3
 conn=sqlite3.connect(':memory:')
 conn.executescript('CREATE TABLE customers(customer_id TEXT,region TEXT,risk_level TEXT);CREATE TABLE accounts(account_id TEXT,customer_id TEXT,account_type TEXT);CREATE TABLE transactions(transaction_id TEXT,account_id TEXT,transaction_time TEXT,cents INTEGER,channel TEXT);')
 for t in ['customers','accounts']: conn.executemany('INSERT INTO '+t+' VALUES (?,?,?)',[[r[k] for k in SCHEMA[t]] for r in clean[t]])
 conn.executemany('INSERT INTO transactions VALUES (?,?,?,?,?)',[(r['transaction_id'],r['account_id'],r['transaction_time'],int(Decimal(r['amount'])*100),r['channel']) for r in clean['transactions']])
 actual=conn.execute('SELECT substr(transaction_time,1,7),count(*),sum(cents) FROM transactions GROUP BY 1 ORDER BY 1').fetchall()
 assert actual==[(x['month'],x['transaction_count'],int(Decimal(x['total_amount'])*100)) for x in m]
 actual=conn.execute('SELECT channel,count(*),sum(cents) FROM transactions GROUP BY channel').fetchall()
 expected={x['channel']:x for x in c}
 for k,n,s in actual: assert (n,cash(s),average(s,n))==(expected[k]['transaction_count'],expected[k]['total_amount'],expected[k]['average_amount'])
 actual=conn.execute('SELECT c.risk_level,count(distinct c.customer_id),count(*),sum(t.cents) FROM transactions t JOIN accounts a ON t.account_id=a.account_id JOIN customers c ON a.customer_id=c.customer_id GROUP BY c.risk_level').fetchall()
 expected={x['risk_level']:x for x in r}
 for k,users,n,s in actual: assert (users,n,average(s,n))==(expected[k]['active_customer_count'],expected[k]['transaction_count'],expected[k]['average_amount'])
 conn.close(); return summary

def fixture(sample):
 raw={t:[dict(r) for r in rows] for t,rows in sample.items()}
 # Inject errors into extra rows, preserving the main clean sample.
 raw['customers'] += [dict(raw['customers'][0]),dict(customer_id='CX',region='北部',risk_level='低'),dict(customer_id='CX',region='北部',risk_level='高'),dict(customer_id='CB',region='北部',risk_level='')]
 raw['accounts'] += [dict(raw['accounts'][0]),dict(account_id='AX',customer_id='CX',account_type='活期存款'),dict(account_id='AY',customer_id='C_MISSING',account_type='活期存款'),dict(account_id='AZ',customer_id=raw['customers'][0]['customer_id'],account_type='活期存款'),dict(account_id='AZ',customer_id=raw['customers'][1]['customer_id'],account_type='活期存款')]
 raw['transactions'].append(dict(raw['transactions'][0]))
 def tx(tid,**kw):
  r=dict(raw['transactions'][0]);r['transaction_id']=tid;r.update(kw);return r
 raw['transactions'] += [tx('TX_CONFLICT',amount='1.00'),tx('TX_CONFLICT',amount='2.00'),tx('TX_NO_ACCOUNT',account_id='A_MISSING'),tx('TX_PARENT_REMOVED',account_id='AX'),tx('TX_MISSING',channel=''),tx('TX_BAD_DATE',transaction_time='2026-02-30 10:00:00'),tx('TX_DATE_FORMAT',transaction_time='2026/01/01'),tx('TX_ZERO',amount='0.00'),tx('TX_NEGATIVE',amount='-1.00'),tx('TX_PRECISION',amount='1.001'),tx('TX_CHANNEL',channel='APP')]
 raw['transactions'].append(tx('TX_AMOUNT_OVERFLOW',amount='10000000000000000.00'))
 return raw

def main():
 p=argparse.ArgumentParser();p.add_argument('--output',type=Path,default=Path(__file__).resolve().parent); args=p.parse_args();root=args.output
 package=Path(__file__).resolve().parent
 if package.resolve()!=root.resolve():
  for name in STATIC_DELIVERY_FILES:
   target=root/name;target.parent.mkdir(parents=True,exist_ok=True)
   shutil.copyfile(package/name,target)
 full,lineage=derive(root)
 # Take 20 inter-account transactions; retain precisely their parent accounts/customers.
 ids={'T'+r['TXN_ID'].zfill(5) for r in read(root/'source'/'amlsim'/'tx.csv')[:20]}
 sample={'transactions':[r for r in full['transactions'] if r['transaction_id'] in ids]}
 aids={r['account_id'] for r in sample['transactions']};sample['accounts']=[r for r in full['accounts'] if r['account_id'] in aids]
 cids={r['customer_id'] for r in sample['accounts']};sample['customers']=[r for r in full['customers'] if r['customer_id'] in cids]
 assert all(10<=len(sample[t])<=20 for t in SCHEMA)
 summaries=[emit(root,'01_sample',sample),emit(root,'02_full',full),emit(root,'03_quality_fixture',fixture(sample))]
 for t in SCHEMA: assert read(root/'01_sample'/'clean'/f'{t}.csv')==read(root/'03_quality_fixture'/'clean'/f'{t}.csv')
 write(root/'lineage'/'transactions_source_map.csv',list(lineage[0]),lineage)
 write(root/'lineage'/'accounts_source_map.csv',['account_id','customer_id','source_account_id','source_primary_customer_id'],[dict(account_id='A'+a['ACCOUNT_ID'].zfill(4),customer_id='C'+a['ACCOUNT_ID'].zfill(4),source_account_id=a['ACCOUNT_ID'],source_primary_customer_id=a['PRIMARY_CUSTOMER_ID']) for a in read(root/'source'/'amlsim'/'accounts.csv')])
 dump(root/'manifest.json',dict(seed=SEED,upstream_commit=COMMIT,datasets=summaries))
 write_checksums(root)
 print(json.dumps(summaries,ensure_ascii=False,indent=2))

if __name__=='__main__':main()
