"""Build compact public NFL injury snapshots. Sources: nflverse-data (CC BY 4.0).
Usage: python scripts/refresh_injuries.py --seasons 2026 [--cache /tmp]
Inputs are fetched from nflverse if not cached. Weekly roster injury reserve is
included where an NFL roster export and completed-game schedule exist.
"""
import argparse, csv, datetime, gzip, io, json, pathlib, re, urllib.request
from collections import defaultdict
ROOT=pathlib.Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser();parser.add_argument('--seasons',nargs='+',type=int,default=list(range(2017,datetime.date.today().year+1)));parser.add_argument('--cache',type=pathlib.Path);args=parser.parse_args()
BASE='https://github.com/nflverse/nflverse-data/releases/download/'
POSITIONS={'QB','RB','FB','WR','TE','K','P','DE','DT','DL','NT','LB','ILB','OLB','CB','DB','S','SS','FS'}
def read(url,cache):
    if args.cache and (args.cache/cache).is_file(): return list(csv.DictReader((args.cache/cache).open(encoding='utf-8-sig')))
    with urllib.request.urlopen(url,timeout=45) as f: return list(csv.DictReader(io.StringIO(f.read().decode('utf-8-sig'))))
def norm(s):return re.sub('[^a-z0-9]','',s.lower())
def pos(p):return {'FB':'RB','NT':'DT','ILB':'LB','OLB':'LB','SS':'S','FS':'S'}.get(p,p)
try: games=read('https://raw.githubusercontent.com/nflverse/nfldata/master/data/games.csv','sr-games.csv')
except Exception: games=[]
played={(x['season'],x['week'],x[k]) for x in games if x['game_type']=='REG' and x.get('home_score')!='' for k in ('away_team','home_team')}
for year in args.seasons:
    try: reports=read(BASE+f'injuries/injuries_{year}.csv',f'sr-injuries-{year}.csv')
    except Exception as e: print(year,'no report data',e);continue
    weeks=defaultdict(lambda:{'gsis':{},'names':{},'sleeper':{}}); maxweek=0
    def add(x,label):
        w=int(x['week']);rec=weeks[str(w)];g=x.get('gsis_id');p=x.get('position','');name=x.get('full_name') or (x.get('first_name','')+' '+x.get('last_name',''))
        if g:rec['gsis'][g]=label
        if name and p:rec['names'][norm(name)+'|'+pos(p)]=label
        if x.get('sleeper_id'):rec['sleeper'][x['sleeper_id']]=label
    for r in reports:
        if (r.get('season_type') or r.get('game_type'))!='REG':continue
        w=int(r['week']);weeks[str(w)];maxweek=max(maxweek,w)
        reason=r.get('report_primary_injury','')
        if r.get('report_status')=='Out' and r.get('position') in POSITIONS and not reason.lower().startswith(('not injury related','personal','rest')):
            add(r,'Out'+(' · '+reason if reason else ''))
    coverage='Weekly Out reports'
    # Weekly roster reserve status codes are available in current exports. Only count IR/PUP on played games.
    if games and year>=2024:
        try:
            roster=read(BASE+f'weekly_rosters/roster_weekly_{year}.csv',f'sr-rosters-{year}.csv')
            for r in roster:
                if r.get('game_type')!='REG' or r.get('position') not in POSITIONS:continue
                w=int(r['week']);team=r.get('team','');
                if (str(year),str(w),team) not in played:continue
                if r.get('status')=='RES' and r.get('status_description_abbr') in ('R01','R48','R04','R05','R27','R47'):
                    weeks[str(w)];add(r,{'R04':'PUP','R05':'Non-football injury reserve','R27':'Non-football illness reserve','R47':'Non-football injury reserve'}.get(r['status_description_abbr'],'Injured reserve'))
            coverage='Weekly Out reports + injury reserve/PUP on scheduled games'
        except Exception as e: print(year,'weekly roster unavailable',e)
    out={'season':year,'sourceWeek':maxweek,'coverage':coverage,'generated':datetime.date.today().isoformat(),'weeks':dict(weeks)}
    path=ROOT/'data'/f'injuries-{year}.json.gz';path.parent.mkdir(exist_ok=True);path.write_bytes(gzip.compress(json.dumps(out,separators=(',',':'),ensure_ascii=False).encode(),mtime=0));print(year,len(weeks),path.stat().st_size)
