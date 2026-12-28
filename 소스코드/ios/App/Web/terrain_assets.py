"""Original 16px terrain art for v0.3.6; no third-party sprites."""
from PIL import Image, ImageDraw
from pathlib import Path
import random, math
out=Path(__file__).parent/'assets'
rng=random.Random(36)
def tile(name,base):
 im=Image.new('RGBA',(16,16),base)
 return im,ImageDraw.Draw(im)
def save(im,n):im.save(out/(n+'.png'))
def box(d,x,y,w,h,c):d.rectangle((x,y,x+w-1,y+h-1),fill=c)
for k in range(5):
 im,d=tile('grass','#80a85c')
 for _ in range(14):
  x,y=rng.randrange(16),rng.randrange(16);box(d,x,y,1,1,rng.choice(['#729b52','#91b665','#87ad5f','#759f56']))
 if k in [1,2,4]:
  for x,y in [(3,5),(10,12)]:
   box(d,x,y,1,2,'#4f8546');box(d,x-1,y,1,1,'#a4c87a');box(d,x+1,y-1,1,2,'#659a50')
 if k==4:
  box(d,12,4,1,3,'#527e43');box(d,11,3,3,1,'#f0d47d');box(d,12,2,1,3,'#f3e7a5')
 save(im,'grass'+str(k))
for k in range(3):
 im,d=tile('path','#bca27a')
 # staggered natural cobblestones, consistent edge geometry
 for y in (0,8):
  for x in range(-4 if y else 0,16,8):
   col=rng.choice(['#d8c5a0','#d1ba92','#cdb58d','#dfcda8'])
   box(d,x+1,y+1,7,6,'#9f865f');box(d,x+1,y,6,6,col)
   box(d,x+2,y,4,1,'#e9d8b3');box(d,x+2,y+5,4,1,'#b59a73')
 save(im,'path'+str(k))
for k in range(3):
 im,d=tile('water','#317e99')
 for j in range(2):
  x=(j*8+k*2)%12;y=(j*7+3+k)%14;box(d,x,y,4,1,'#4f9eb0');box(d,x+1,y+1,5,1,'#3c8ba3')
 save(im,'water'+str(k))
for k in range(3):
 im,d=tile('sand','#e4c891')
 for j in range(9):
  x,y=rng.randrange(16),rng.randrange(16);box(d,x,y,1,1,rng.choice(['#d1b57d','#efd8a5','#bfa571']))
 if k==2:box(d,7,5,3,2,'#f8e3b6');box(d,8,7,2,1,'#bc9f73')
 save(im,'sand'+str(k))
# Entire original shore overlay is exactly aligned to 16px world cells;
# pixel centers share the collision ellipse used by Core. Water edge and sand
# remain consistent at any camera offset, without tile outlines.
im=Image.new('RGBA',(176,192));pix=im.load()
for y in range(192):
 for x in range(176):
  wx,wy=x+16+.5,y+176+.5;q=((wx-105)/77)**2+((wy-275)/79)**2
  r=rng.random()
  if q<.44:c='#317e99' if r>.018 else '#408ba0'
  elif q<.63:c='#499eac' if r>.035 else '#5aafbb'
  elif q<.69:c='#8ac9bd' if r>.18 else '#d5ead2'
  elif q<.73:c='#adab75'
  elif q<.96:c='#e0c18b' if r>.07 else '#ceb078'
  elif q<1.03:c='#a3ae6b' if r>.45 else '#80a85c'
  else:continue
  pix[x,y]=tuple(bytes.fromhex(c[1:]))+(255,)
save(im,'lagoon')
# Rich layered original tree canopy, worn bark and shaded leaves.
for n,colors in [('tree',['#254b39','#346a43','#4e8b4d','#70a957','#a4c873']),('goldtree',['#654c33','#97733a','#b49943','#d1b75d','#f2d382'])]:
 im=Image.new('RGBA',(36,50));d=ImageDraw.Draw(im)
 d.ellipse((1,40,34,49),fill='#425d3c88')
 box(d,15,27,8,19,'#574336');box(d,17,31,3,13,'#a67c4b');box(d,15,43,11,2,'#64523a')
 for cx,cy,rx,ry in [(17,19,15,18),(9,23,8,12),(26,24,9,11),(18,30,13,10)]:
  d.ellipse((cx-rx,cy-ry,cx+rx,cy+ry),fill=colors[0])
 for cx,cy,rx,ry in [(17,15,12,13),(8,22,7,9),(26,20,7,9),(18,27,11,10),(25,29,8,7)]:
  d.ellipse((cx-rx,cy-ry,cx+rx,cy+ry),fill=colors[1])
 for cx,cy,rx,ry in [(12,10,8,7),(20,9,7,7),(8,19,6,7),(19,19,10,8),(27,18,5,6),(13,27,7,6),(25,27,5,5)]:
  d.ellipse((cx-rx,cy-ry,cx+rx,cy+ry),fill=colors[2]);d.ellipse((cx-rx+1,cy-ry+1,cx+rx-2,cy+ry-4),fill=colors[3])
  box(d,cx-2,cy-ry+2,3,1,colors[4]);box(d,cx-3,cy-ry+3,2,1,colors[4])
 save(im,n)
# Resident bust portraits (original designs, distinct palette).
for i,(hair,shirt,skin) in enumerate([('#694331','#4d8e85','#e8be91'),('#493d55','#bc8757','#e1a87c'),('#a07648','#537ca3','#f2cba4'),('#353e43','#a9717a','#bc865f')]):
 im=Image.new('RGBA',(48,56));d=ImageDraw.Draw(im)
 d.ellipse((8,3,39,36),fill='#34383b');d.ellipse((10,5,37,36),fill=hair)
 d.polygon([(3,55),(5,43),(17,37),(30,37),(43,43),(46,55)],fill=shirt)
 box(d,20,32,9,10,skin);d.polygon([(13,13),(34,13),(35,28),(30,35),(18,35),(12,29)],fill=skin)
 d.polygon([(10,20),(10,12),(16,7),(32,7),(38,15),(32,17),(28,13),(22,18),(16,14),(13,21)],fill=hair)
 box(d,17,23,3,3,'#353b40');box(d,28,23,3,3,'#353b40');box(d,17,23,1,1,'#fff2d4');box(d,28,23,1,1,'#fff2d4')
 box(d,22,30,5,1,'#a86656');box(d,13,28,3,1,'#d4947c');box(d,31,28,3,1,'#d4947c')
 d.polygon([(11,41),(18,37),(24,45),(30,37),(37,41),(29,50),(19,50)],fill='#e6d2a0')
 save(im,'portrait'+str(i))
# Cottage and traveler home use separate architecture and shingle patterns.
for n,roof,roofdark,highlight,wall in [('cottage','#a45b42','#7b4436','#c27d54','#ecd3aa'),('house','#537b91','#385365','#789caf','#d7c8a8')]:
 im=Image.new('RGBA',(76,76));d=ImageDraw.Draw(im)
 d.ellipse((2,63,73,75),fill='#425c3c80')
 box(d,12,34,52,34,'#695244');box(d,14,36,48,30,wall);box(d,14,36,48,4,'#af9878')
 for y in range(42,66,6):box(d,14,y,48,1,'#baa081')
 for x in [14,30,46,60]:box(d,x,38,2,28,'#92714e')
 box(d,12,65,52,4,'#76644d');box(d,14,66,48,1,'#a8926f')
 # Raised gable with individually shaded overlapping roof tiles.
 mask=Image.new('1',(76,76));m=ImageDraw.Draw(mask);m.polygon([(3,32),(37,5),(72,32),(72,36),(3,36)],fill=1)
 roofim=Image.new('RGBA',(76,76));r=ImageDraw.Draw(roofim)
 r.rectangle((0,0,75,75),fill=roofdark)
 for y in range(7,35,5):
  for x in range(-5+(y//5%2)*4,76,9):
   box(r,x,y,8,4,roof);box(r,x+1,y,6,1,highlight);box(r,x+1,y+3,7,1,roofdark)
 im.paste(roofim,(0,0),mask);box(d,3,33,70,4,roofdark);box(d,6,33,64,1,highlight)
 # Chimney and glazed windows with shutters and flower box.
 box(d,51,5,9,13,'#796454');box(d,50,4,11,3,'#b29c87');box(d,52,9,7,1,'#af8b71')
 for x in (20,48):
  box(d,x-3,43,3,12,roofdark);box(d,x+9,43,3,12,roofdark)
  box(d,x,42,9,13,'#665447');box(d,x+1,43,7,10,'#9dc7c9')
  box(d,x+4,43,1,10,'#e8d4ad');box(d,x+1,47,7,1,'#e8d4ad');box(d,x-1,54,11,2,'#795b3f')
  for z in range(3):box(d,x+z*3,52-(z%2),2,2,['#c79e68','#e4b39d','#d9c87f'][z])
 box(d,33,44,13,23,'#5b4438');box(d,35,46,9,20,'#99724b');box(d,37,47,1,18,'#af8a58');box(d,42,56,2,2,'#e9c477')
 box(d,31,67,17,3,'#ac9e80');box(d,30,70,19,2,'#c4b495')
 if n=='house':
  box(d,27,23,22,9,'#394f5c');box(d,29,25,18,6,'#b8d5d2')
  box(d,37,25,2,6,'#607b81');box(d,27,22,22,2,'#a2b7b4')
 save(im,n)
