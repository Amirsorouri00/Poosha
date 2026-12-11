"""Strict MatchSpec v1 validation. No model or I/O dependency."""
import unicodedata
CATEGORIES={'top','bottom','shoes','bag','layer','other'}
CORE={'top','bottom','shoes'}
PATTERNS={'solid','striped','checked','floral','printed','other'}
OCCASIONS={'daily','work','party','gym','cafe','travel'}
class ContractError(ValueError): pass

def norm(s):
 return ' '.join(unicodedata.normalize('NFKC',s).translate(str.maketrans({'ي':'ی','ى':'ی','ك':'ک','\u200c':' ','\u200d':' '})).lower().split())

def spec_validate(spec,wardrobe):
 fields={'version','occasion','required','colors','locked','excluded','strictColor','allowUnknown','lockLabels'}
 if not isinstance(spec,dict) or not fields<=set(spec)<=fields|{'patternPreferences'} or type(spec['version']) is not int or spec['version']!=1 or not isinstance(spec['occasion'],str) or spec['occasion'] not in OCCASIONS:raise ContractError('Invalid MatchSpec version or occasion.')
 for k in ('required','locked','excluded'):
  v=spec[k]
  if not isinstance(v,list) or not all(isinstance(x,str) and 0<len(x)<=100 for x in v) or len(v)!=len(set(v)):raise ContractError('Invalid MatchSpec list.')
 if not CORE<=set(spec['required']) or not set(spec['required'])<=CATEGORIES:raise ContractError('Invalid required categories.')
 if type(spec['strictColor']) is not bool or type(spec['allowUnknown']) is not bool or not isinstance(spec['colors'],dict) or not all(k in CATEGORIES and isinstance(v,str) and len(v)<=100 for k,v in spec['colors'].items()):raise ContractError('Invalid color rules.')
 patterns=spec.get('patternPreferences',{})
 if not isinstance(patterns,dict) or not all(k in CATEGORIES and isinstance(v,str) and v in PATTERNS for k,v in patterns.items()):raise ContractError('Invalid pattern preferences.')
 labels=spec['lockLabels']
 if not isinstance(labels,list) or not all(isinstance(x,dict) and set(x)=={'id','name','category'} and isinstance(x['id'],str) and isinstance(x['name'],str) and len(x['name'])<=200 and isinstance(x['category'],str) and x['category'] in CATEGORIES for x in labels) or sorted(x['id'] for x in labels)!=sorted(spec['locked']):raise ContractError('Invalid lock labels.')
 by_id={g['id']:g for g in wardrobe}
 if not set(spec['locked'])<=by_id.keys():raise ContractError('Locked garment missing.')
 if set(spec['locked'])&set(spec['excluded']):raise ContractError('Locked garment excluded.')
 locks=[by_id[i]['category'] for i in spec['locked']]
 if len(locks)!=len(set(locks)) or not set(locks)<=set(spec['required']):raise ContractError('Conflicting locks.')
 for i in spec['locked']:
  if not fits(by_id[i],spec):raise ContractError('Locked garment violates confirmed rules.')
 for cat in spec['required']:
  if not any(g['category']==cat and fits(g,spec) for g in wardrobe):raise ContractError('Required garment unavailable.')
 return spec

def fits(g,s):
 return g['id'] not in s['excluded'] and (s['occasion'] in g['occasions'] or (s['allowUnknown'] and not g['occasions'])) and (not s['strictColor'] or not norm(s['colors'].get(g['category'],'')) or norm(g['color'])==norm(s['colors'][g['category']]))

def check(ids,p):
 s=p['matchSpec']; by_id={g['id']:g for g in p['wardrobe']}
 if not isinstance(ids,list) or not all(isinstance(i,str) and i in by_id for i in ids) or len(ids)!=len(set(ids)):raise ContractError('Unknown or repeated garment ID.')
 cats=[by_id[i]['category'] for i in ids]
 if set(cats)!=set(s['required']) or len(cats)!=len(set(cats)):raise ContractError('Missing or conflicting required categories.')
 if not set(s['locked'])<=set(ids):raise ContractError('Locked garment omitted.')
 if p.get('anchor') and p['anchor'] not in ids:raise ContractError('Anchor omitted.')
 if not all(fits(by_id[i],s) for i in ids):raise ContractError('Outfit violates exclusion, color or occasion.')
