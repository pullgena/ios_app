from PIL import Image,ImageDraw
import random, pathlib
OUT=pathlib.Path(__file__).resolve().parent/'assets'; random.seed(18)
def new(w,h):
 im=Image.new('RGBA',(w,h)); return im,ImageDraw.Draw(im)
def save(im,n): im.save(OUT/(n+'.png'))
def rect(d,b,c): d.rectangle(b,fill=c)
def poly(d,p,c): d.polygon(p,fill=c)
# 16x16 original tiles, several variants
for k in range(5):
 im,d=new(16,16);rect(d,(0,0,15,15),'#73984f')
 for i in range(22):
  x,y=random.randrange(16),random.randrange(16);rect(d,(x,y,x+random.randrange(2),y),'#80a756' if i%2 else '#668c47')
 if k==2:
  for x,y in [(3,5),(12,11)]: rect(d,(x,y,x,y+2),'#47783b');rect(d,(x-1,y,x+1,y),'#a5c46c')
 if k==3: rect(d,(5,10,6,11),'#e6d28c');rect(d,(6,9,6,11),'#f3e8b5')
 save(im,f'grass{k}')
for k in range(3):
 im,d=new(16,16);rect(d,(0,0,15,15),'#c1a575')
 for i in range(16):
  x,y=random.randrange(16),random.randrange(16);rect(d,(x,y,x+random.randrange(2),y),random.choice(['#b79a6b','#d1b588','#b69a71']))
 save(im,f'path{k}')
for k in range(3):
 im,d=new(16,16);rect(d,(0,0,15,15),'#4c9395')
 for j in range(3):
  x,y=(j*7+k*3)%13,(j*5+k)%15;rect(d,(x,y,x+3,y),'#7cb9af');rect(d,(x+1,y+1,x+5,y+1),'#5da6a5')
 save(im,f'water{k}')
# tree sprite
for n,col in [('tree','#39774c'),('goldtree','#a88440')]:
 im,d=new(36,50);d.ellipse((3,42,33,49),fill='#506d42');rect(d,(15,29,22,45),'#65503b');rect(d,(17,29,19,44),'#9a7a4a');poly(d,[(3,35),(3,19),(7,19),(7,10),(13,10),(13,4),(24,4),(24,8),(30,8),(30,17),(34,17),(34,34),(28,34),(28,39),(8,39),(8,35)],'#27563c');poly(d,[(5,29),(5,17),(10,17),(10,9),(16,9),(16,5),(23,5),(23,12),(30,12),(30,19),(32,19),(32,30),(26,30),(26,34),(10,34),(10,29)],col);poly(d,[(9,19),(9,13),(15,13),(15,8),(21,8),(21,13),(26,13),(26,20),(20,20),(20,25),(12,25)],'#6a9852' if n=='tree' else '#d0ae59');rect(d,(11,28,14,30),'#77a65e');rect(d,(24,24,27,26),'#77a65e');save(im,n)
# buildings handcrafted pixel forms
for n,roof,wall in [('cottage','#a75a44','#d9bc8f'),('shop','#477b83','#e0c39a'),('house','#936c9d','#e4cba1'),('hall','#9c7240','#dbbe96'),('castle','#64788c','#b8b9b0')]:
 im,d=new(76,76);d.ellipse((5,64,71,74),fill='#527043');rect(d,(12,33,63,68),'#715340');rect(d,(14,35,61,65),wall);rect(d,(16,37,59,39),'#b38d65');rect(d,(13,63,64,67),'#77624d');rect(d,(34,46,45,65),'#513d38');rect(d,(36,48,43,64),'#936c4a');rect(d,(41,56,42,57),'#eac678');
 for x in [20,49]:
  rect(d,(x,43,x+8,53),'#614f48');rect(d,(x+1,44,x+7,51),'#91bcc0');rect(d,(x+4,44,x+4,51),'#e8d6a8');rect(d,(x+1,47,x+7,47),'#e8d6a8')
 for x in [15,31,46,60]: rect(d,(x,38,x+1,64),'#977052')
 poly(d,[(4,35),(4,31),(8,31),(8,26),(13,26),(13,21),(19,21),(19,16),(25,16),(25,11),(32,11),(32,5),(43,5),(43,11),(50,11),(50,16),(56,16),(56,21),(63,21),(63,26),(69,26),(69,31),(72,31),(72,35)],'#573d39');poly(d,[(7,31),(37,7),(69,31),(69,33),(7,33)],roof)
 for y in range(15,32,5):
  left=max(9,37-(y-7)*1.25);right=min(67,37+(y-7)*1.25);rect(d,(int(left),y,int(right),y+1),tuple(min(255,int(roof[i:i+2],16)+18) for i in (1,3,5)))
 rect(d,(49,8,55,19),'#775c50');rect(d,(48,7,56,9),'#aa8d78');rect(d,(8,34,68,37),'#6b4639')
 if n=='shop':
  for x in range(17,61,7):rect(d,(x,37,x+5,42),'#e8d29e' if x%2 else '#b95d57')
  rect(d,(31,39,48,44),'#594d3e');rect(d,(33,40,46,42),'#e8cc8d')
 if n=='castle':
  for x in [3,58]:
   rect(d,(x,21,x+14,64),'#777e80');rect(d,(x+2,25,x+12,62),'#c5c5bb');rect(d,(x,19,x+14,24),'#8b979c');rect(d,(x+1,15,x+4,21),'#929da2');rect(d,(x+10,15,x+13,21),'#929da2');rect(d,(x+5,34,x+9,44),'#4a6470')
 save(im,n)
# fountain, farm, lamp, flowers, bench
im,d=new(48,40);d.ellipse((1,26,46,39),fill='#526c43');d.ellipse((2,10,45,35),fill='#69777b');d.ellipse((5,12,42,31),fill='#c3c7b8');d.ellipse((9,14,38,28),fill='#47989e');rect(d,(21,4,26,24),'#879c9d');rect(d,(19,4,28,7),'#d6d7c4');rect(d,(22,0,25,3),'#b1e0d2');d.line([(23,4),(15,12),(13,22)],fill='#b5e3e5',width=2);d.line([(25,4),(32,12),(34,23)],fill='#b5e3e5',width=2);save(im,'fountain')
im,d=new(56,48);rect(d,(2,5,53,45),'#69533d');rect(d,(5,8,50,42),'#a37b4e');
for y in [12,22,32]:
 for x in range(10,50,9):rect(d,(x-2,y+3,x+2,y+5),'#d2a452');rect(d,(x,y,x,y+5),'#386841');rect(d,(x-3,y,x+3,y+1),'#7ea654')
save(im,'farm')
im,d=new(16,48);rect(d,(4,44,11,46),'#44554d');rect(d,(7,16,9,44),'#4d514b');rect(d,(4,7,12,17),'#4e5750');rect(d,(6,9,10,15),'#f3d893');poly(d,[(2,8),(8,1),(14,8)],'#4c5149');save(im,'lamp')
im,d=new(26,18)
for x,y,c in [(4,4,'#e9c4cf'),(13,2,'#f5df9e'),(21,7,'#e2ad87')]:rect(d,(x,y+3,x+1,y+10),'#3f7d44');rect(d,(x-2,y+1,x+3,y+3),c);rect(d,(x,y-1,x+1,y+5),c);rect(d,(x,y+1,x+1,y+2),'#f8e4ab')
save(im,'flowers')
im,d=new(30,20);rect(d,(3,7,26,15),'#75543d');rect(d,(5,6,24,10),'#bd9563');rect(d,(5,12,24,14),'#cfa774');rect(d,(5,15,7,18),'#504e45');rect(d,(23,15,25,18),'#504e45');save(im,'bench')
# player and npc sprites directional walking frames, individual pixels
for who,shirt,hair in [('player','#5d849b','#583c30'),('npc','#ab7959','#645542')]:
 for direction in ['down','up','left','right']:
  for frame in range(3):
   im,d=new(18,27);d.ellipse((2,23,15,26),fill='#52634888');rect(d,(5,3,12,12),'#594334');rect(d,(4,4,13,10),hair);rect(d,(6,2,11,4),hair);rect(d,(5,8,12,13),'#e7b78b' if direction!='up' else hair)
   if direction=='down':rect(d,(6,10,6,11),'#38383b');rect(d,(11,10,11,11),'#38383b')
   if direction in ['left','right']:x=5 if direction=='left' else 12;rect(d,(x,10,x,11),'#38383b')
   rect(d,(5,14,12,20),shirt);rect(d,(3,14,4,19),'#dab08a');rect(d,(13,14,14,19),'#dab08a');rect(d,(7,14,7,19),'#ffffff33');rect(d,(5,20,12,21),'#523f39');a=frame==1;b=frame==2;rect(d,(5,22,7,24+int(a)),'#3d454f');rect(d,(10,22,12,24+int(b)),'#3d454f');rect(d,(4,24+int(a),7,25+int(a)),'#544136');rect(d,(10,24+int(b),13,25+int(b)),'#544136');save(im,f'{who}_{direction}_{frame}')
# pixel icons
for name in ['coin','calendar','trophy','houseicon','gear','bag','phone','pc','antenna','server','check','warning','error','info','plus','minus','reset']:
 im,d=new(32,32);c='#efe1b4';s='#324b46';
 if name=='coin':d.ellipse((3,3,28,28),fill='#a97435');d.ellipse((5,5,26,26),fill='#ebbf5a');d.ellipse((8,8,23,23),outline='#c8923b',width=2);rect(d,(14,10,17,22),'#fff0a5')
 elif name=='phone':rect(d,(8,2,23,29),s);rect(d,(10,5,21,24),'#82b6b4');rect(d,(14,26,17,27),c)
 elif name=='pc':rect(d,(3,4,28,22),s);rect(d,(5,6,26,19),'#82b6b4');poly(d,[(3,23),(28,23),(31,28),(0,28)],'#71857a');rect(d,(9,24,22,25),c)
 elif name=='antenna':d.line([(16,8),(7,29),(25,29),(16,8)],fill=s,width=2);rect(d,(15,8,17,28),s);d.ellipse((13,5,19,11),fill='#58a882');d.arc((5,0,27,20),25,155,fill='#58a882',width=2);d.arc((5,0,27,20),205,335,fill='#58a882',width=2)
 elif name=='server':rect(d,(6,2,25,29),s);rect(d,(8,4,23,27),'#78938b');
 if name=='server':
  for y in [6,13,20]:rect(d,(10,y,21,y+5),'#425d56');rect(d,(18,y+1,20,y+3),'#72d29b')
 elif name=='houseicon':poly(d,[(3,14),(16,3),(29,14)],'#ae6950');rect(d,(7,14,25,28),'#dbc29b');rect(d,(13,18,19,28),'#745847')
 elif name=='calendar':rect(d,(4,6,28,28),s);rect(d,(6,9,26,26),c);rect(d,(6,9,26,14),'#b96550');rect(d,(10,3,12,9),s);rect(d,(20,3,22,9),s);rect(d,(12,18,20,23),'#70918a')
 elif name=='trophy':rect(d,(8,5,23,15),'#deb959');rect(d,(11,15,20,20),'#deb959');rect(d,(14,20,17,26),'#bc9145');rect(d,(9,26,22,29),'#e9c76d');d.line([(8,7),(3,7),(3,14),(9,17)],fill='#deb959',width=2);d.line([(23,7),(28,7),(28,14),(23,17)],fill='#deb959',width=2)
 elif name=='gear':d.ellipse((5,5,26,26),fill=s);d.ellipse((12,12,19,19),fill=c);rect(d,(14,1,17,5),s);rect(d,(14,26,17,30),s);rect(d,(1,14,5,17),s);rect(d,(26,14,30,17),s)
 elif name=='bag':poly(d,[(10,4),(22,4),(19,10),(26,18),(26,28),(6,28),(6,18),(13,10)],'#aa7748');rect(d,(11,10,21,12),'#e4c383');rect(d,(14,17,17,24),'#efc75d')
 elif name in ['check','warning','error','info']:
  color={'check':'#3e9e70','warning':'#de9247','error':'#c6534f','info':'#4f88af'}[name];d.ellipse((3,3,28,28),fill=color)
  if name=='check':d.line([(9,16),(14,21),(23,10)],fill='white',width=3)
  elif name=='error':d.line([(10,10),(22,22)],fill='white',width=3);d.line([(22,10),(10,22)],fill='white',width=3)
  else:rect(d,(14,8,17,19),'white');rect(d,(14,22,17,24),'white')
 elif name in ['plus','minus','reset']:
  if name=='reset':d.arc((5,5,26,26),30,330,fill=s,width=4);poly(d,[(4,6),(13,6),(4,15)],s)
  else:rect(d,(5,13,26,18),s);rect(d,(13,5,18,26),s) if name=='plus' else None
 save(im,name)
# Iron-gated fishing spot UI icon; original 32×32 pixel art.
im,d=new(32,32)
rect(d,(3,24,28,29),'#4b989e');rect(d,(5,26,13,26),'#a2d4c9');rect(d,(18,28,25,28),'#a2d4c9')
d.line([(5,26),(8,18),(12,10),(20,4)],fill='#6e4937',width=3)
d.line([(20,4),(25,7),(26,19)],fill='#bdc7b7',width=1)
rect(d,(24,19,28,24),'#ae5746');rect(d,(25,19,27,20),'#f0ebc7')
save(im,'fishing')
