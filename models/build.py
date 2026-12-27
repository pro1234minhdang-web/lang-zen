"""Làng Zen | timberwork kit. Model coordinates: x across, y up, z toward visitor."""
from pathlib import Path
from math import sin,cos,pi,isfinite
import bpy,json
here=Path(__file__).resolve().parent
config=json.loads((here/'web.json').read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
palette={}
for name,col in zip(config['materials'],[(.23,.065,.019),(.37,.035,.012),(.91,.48,.097),(.014,.15,.128),(.036,.06,.1)]):
    mat=bpy.data.materials.new(name)
    mat.diffuse_color=(*col,1)
    mat.metallic=.47 if name=='gold' else .05
    mat.roughness=.42
    palette[name]=mat
parts={}
def begin(name):
    global col
    col=bpy.data.collections.new(name)
    scene.collection.children.link(col)
    parts[name]=col
def obj(data,name,mat):
    ob=bpy.data.objects.new(name,data)
    col.objects.link(ob)
    data.materials.append(palette[mat])
    return ob
def relief(path,z,d,mat='teak',b=.007,name='Relief'):
    c=bpy.data.curves.new(name,'CURVE')
    c.dimensions='2D'
    c.fill_mode='BOTH'
    c.extrude=d*.5
    c.bevel_depth=b
    c.bevel_resolution=0
    s=c.splines.new('POLY')
    s.points.add(len(path)-1)
    for pt,(x,y) in zip(s.points,path):pt.co=(x,y,0,1)
    s.use_cyclic_u=True
    o=obj(c,name,mat)
    o.rotation_euler.x=pi/2
    o.location.y=-z
def board(x,y,z,w,h,d,mat='teak',b=.007):
    relief([(x+i*w/2,y+j*h/2) for i,j in [(-1,-1),(1,-1),(1,1),(-1,1)]],z,d,mat,b,'Rail')
def sweep(path,r,mat='gold',smooth=True,name='Carving'):
    c=bpy.data.curves.new(name,'CURVE')
    c.dimensions='3D';c.resolution_u=3
    c.bevel_depth=r;c.bevel_resolution=1;c.use_fill_caps=True
    s=c.splines.new('BEZIER' if smooth else 'POLY')
    pts=s.bezier_points if smooth else s.points
    pts.add(len(path)-1)
    for pt,p in zip(pts,path):
        x,y,z=p[:3]
        if smooth:
            pt.co=(x,-z,y);pt.handle_left_type=pt.handle_right_type='AUTO'
        else:pt.co=(x,-z,y,1)
        pt.radius=p[3] if len(p)>3 else 1
    obj(c,name,mat)
def ring(x,y,z,r,t,mat='gold',n=24):
    sweep([(x+r*cos(a*2*pi/n),y+r*sin(a*2*pi/n),z) for a in range(n+1)],t,mat,False,'Ring')
def bloom(x,y,z,r,mat='gold'):
    for j in range(6):
        a=j*pi/3
        relief([(x+r*(u*cos(a)-v*sin(a)),y+r*(u*sin(a)+v*cos(a))) for u,v in [(.09,0),(.47,.24),(.78,.21),(1,0),(.78,-.21),(.47,-.24)]],z,.012,mat,.002,'Lotus')
    ring(x,y,z+.007,r*.15,r*.075,'red',10)
def turn(profile,mat='teak',n=16):
    verts=[(r*cos(i*2*pi/n),r*sin(i*2*pi/n),y) for y,r in profile for i in range(n)]
    faces=[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(len(profile)-1) for i in range(n)]
    m=bpy.data.meshes.new('Turning');m.from_pydata(verts,[],faces)
    for p in m.polygons:p.use_smooth=True
    obj(m,'Turning',mat)
begin('Portal')
board(0,2.663,.06,2.44,.21,.22,'red')
board(0,2.812,.055,2.58,.08,.29)
board(0,2.558,.184,2.44,.021,.026,'gold')
for s in (-1,1):
    board(s*.879,1.37,.045,.156,2.43,.215,'red')
    board(s*.8,1.37,.16,.018,2.42,.02,'gold')
    # Carved cloud spandrel with a continuous scalloped inner edge.
    path=[(.799,1.88),(.697,1.985),(.719,2.045),(.608,2.106),(.596,2.216),(.54,2.268),(.46,2.259),(.405,2.33),(.283,2.358),(.218,2.441),(.155,2.435),(0,2.49),(0,2.56),(.799,2.56)]
    relief([(s*x,y) for x,y in path],.095,.087,'teak',.012,'Cloud spandrel')
    sweep([(s*x,y,.15) for x,y in path[:-2]],.011,'gold')
    sweep([(s*x,y,.156) for x,y in [(.73,2.04),(.699,2.24),(.61,2.4),(.407,2.484),(.259,2.482)]],.018,'red')
    bloom(s*.699,2.436,.169,.079)
    for k in range(3):
        x=s*(.29+.32*k)
        sweep([(x-.147,2.668,.19),(x,2.598,.19),(x+.147,2.668,.19),(x,2.729,.19),(x-.147,2.668,.19)],.011,'gold',False)
bloom(0,2.656,.211,.132)
begin('Leaf')
board(0,.557,0,.62,.75,.066,'red')
for s in (-1,1):
    board(.312*s,1.344,0,.064,2.39,.093)
    board(.252*s,.561,.046,.021,.619,.022,'gold')
for y in [.19,.929,1.054,2.391,2.496]:board(0,y,0,.622,.078,.09)
for i in range(-2,3):
    x=.116*i
    for y in [1.184,2.26]:board(x,y,0,.023,.23,.042,'teak',.002)
    sweep([(x,1.29,0),(x+.057,1.495,0),(x-.057,1.72,0),(x+.057,1.945,0),(x,2.155,0)],.014,'teak',False)
ring(0,.56,.045,.215,.014)
bloom(0,.56,.064,.183)
ring(.212,1.025,.115,.057,.012)
board(.212,1.064,.082,.044,.07,.079,'gold')
begin('Window')
for r,t,m in [(.495,.033,'teak'),(.45,.012,'gold'),(.314,.019,'teak'),(.122,.018,'teak')]:ring(0,0,.028,r,t,m,32)
for i in range(12):
    a=i*pi/6
    sweep([(r*cos(a+b),r*sin(a+b),.022) for r,b in [(.124,0),(.314,.254),(.451,0)]],.014,'teak',False)
bloom(0,0,.047,.103)
begin('Column')
turn([(0,.193),(.045,.211),(.094,.211),(.108,.182),(.128,.153),(.154,.173),(.188,.154),(.236,.124),(.345,.107),(.56,.119),(2.51,.104),(2.59,.122),(2.651,.126),(2.664,.147),(2.742,.132),(2.824,.201),(2.87,.216),(2.886,.19),(2.94,.23),(3,.232)],'red',20)
for h,r in [(.114,.184),(.194,.157),(.307,.122),(2.59,.128),(2.689,.15),(2.87,.22)]:
    turn([(h-.014,r*.96),(h,r),(h+.014,r*.96)],'gold')
begin('Brace')
relief([(0,0),(.821,0),(.695,-.12),(.562,-.136),(.51,-.235),(.405,-.215),(.248,-.354),(.18,-.508),(.075,-.58),(0,-.71)],0,.108,'red')
sweep([(.049,-.565,.063),(.202,-.319,.063),(.491,-.109,.063),(.722,-.056,.063)],.014)
bloom(.149,-.129,.073,.113)
begin('Finial')
# Swept ceramic leaves and gilt curled tips for the roof ends.
relief([(-.27,-.12),(.229,-.096),(.51,.025),(.696,.239),(.857,.642),(.657,.455),(.49,.405),(.612,.674),(.428,.523),(.218,.276),(-.175,.147)],0,.102,'blue',.019)
for s in (-1,1):
    sweep([(-.25,-.061,s*.067),(.38,.035,s*.073),(.65,.272,s*.069),(.847,.625,s*.056,.18)],.027)
    sweep([(-.14,.126,s*.074),(.22,.196,s*.082),(.448,.444,s*.069),(.59,.641,s*.061,.17)],.024,'jade')
    sweep([(.551,.232,s*.083),(.317,.162,s*.085),(.197,.076,s*.085),(.065,.102,s*.083),(.083,.183,s*.082),(.137,.151,s*.081,.27)],.016)
    bloom(.355,.24,.091*s,.097)
sweep([(-.13,.114,0),(.165,.306,0),(.092,.471,0),(-.017,.422,0),(.026,.372,0,.24)],.044,'blue')
begin('Chair')
board(0,.432,0,.504,.064,.453)
board(0,.476,0,.443,.023,.381,'jade')
for s in [-1,1]:
    for z in [-.178,.178]:
        sweep([(s*.23,.01,z*1.17,.69),(s*.197,.242,z),(s*.209,.412,z,1.07)],.034,'teak')
    sweep([(s*.201,.42,-.185),(s*.18,.661,-.218),(s*.238,.936,-.261)],.026,'teak')
    sweep([(s*.218,.429,.168),(s*.222,.657,.154),(s*.19,.686,-.2)],.022,'teak')
sweep([(-.295,.945,-.238),(0,.99,-.301),(.295,.945,-.238)],.039,'teak')
ring(0,.756,-.238,.16,.024,'teak')
bloom(0,.756,-.228,.136)
# Slatted hardwood courtyard settle with raised arms, shaped apron and open fretwork.
begin('Settle')
for j in range(5):board(0,.478,(j-2)*.103,1.866,.058,.084,'teak',.006)
for s in [-1,1]:
    for t in [-1,1]:
        x,z=s*.774,t*.183
        sweep([(x*1.046,.012,z*1.22,1.05),(x*1.012,.061,z*1.14,1.1),
            (x*.976,.194,z,.838),(x,.33,z,1),(x,.46,z,1.12)],.053,'teak')
        board(x,.368,z,.123,.042,.114,'red',.005)
    board(.775*s,.277,0,.066,.056,.37)
    sweep([(s*.789,.478,.176),(s*.821,.642,.216),(s*.883,.687,.145),
        (s*.844,.666,-.148),(s*.814,.503,-.194)],.032,'teak')
    sweep([(s*.808,.424,-.194),(s*.774,.65,-.227),(s*.806,.961,-.284)],.044,'teak')
    relief([(s*x,y) for x,y in [(.062,.436),(.773,.436),(.773,.253),(.69,.269),(.65,.313),(.58,.321),(.526,.37),(.166,.37),(.12,.324),(.062,.32)]],.176,.05,'red')
    for i in range(1,6):
        x=s*i*.118
        sweep([(x,.539,-.213),(x+s*.052,.7,-.233),(x,.872,-.265)],.014,'teak',False)
board(0,.542,-.221,1.608,.06,.055)
board(0,.897,-.265,1.616,.069,.074)
sweep([(-.933,1.041,-.29),(-.794,.987,-.29),(0,.959,-.29),(.794,.987,-.29),(.933,1.041,-.29)],.047,'teak')
ring(0,.727,-.216,.153,.023,'red')
bloom(0,.727,-.202,.123)
board(0,.397,.178,.201,.09,.057,'teak')
bloom(0,.397,.218,.056)
begin('Planter')
turn([(.012,.119),(.032,.132),(.054,.129),(.067,.108),(.087,.129),
    (.149,.189),(.214,.219),(.302,.237),(.354,.226),(.368,.204),
    (.39,.206),(.4,.246),(.432,.243),(.449,.211),(.44,.18),(.408,.179),(.335,.189)],'blue',32)
for h,r in [(.078,.131),(.353,.233),(.412,.25)]:
    turn([(h-.009,r-.006),(h,r),(h+.008,r-.007)],'gold',32)
for i in range(16):
    a=2*pi*i/16
    sweep([(r*cos(a+t),y,r*sin(a+t)) for y,r,t in [(.103,.151,.0),(.212,.221,.115),
        (.321,.235,.0),(.212,.221,-.115),(.103,.151,.0)]],.005,'jade',False)
bpy.context.preferences.filepaths.save_version=0
# Lay out an editable catalogue; the exported parts have local origins.
offsets={}
for i,(name,collection) in enumerate(parts.items()):
    offsets[name]=3.2*(i%4)-4.8,-(i//4)*3
    for ob in collection.objects:
        ob.location.x+=offsets[name][0];ob.location.y+=offsets[name][1]
bpy.ops.wm.save_as_mainfile(filepath=str(here/'Joinery.blend'))
graph=bpy.context.evaluated_depsgraph_get()
root=bpy.data.objects.new(config['root'],None);scene.collection.objects.link(root)
counts={}
for name,collection in parts.items():
    meshes=[]
    for ob in list(collection.objects):
        m=bpy.data.meshes.new_from_object(ob.evaluated_get(graph))
        mat=ob.matrix_world.copy()
        mat.translation.x-=offsets[name][0];mat.translation.y-=offsets[name][1]
        m.transform(mat)
        node=bpy.data.objects.new('joined',m)
        scene.collection.objects.link(node)
        meshes.append(node)
        bpy.data.objects.remove(ob,do_unlink=True)
    bpy.ops.object.select_all(action='DESELECT')
    for node in meshes:node.select_set(True)
    bpy.context.view_layer.objects.active=meshes[0]
    bpy.ops.object.join()
    o=meshes[0];o.name=name;o.parent=root
    m=o.data
    uv=m.uv_layers.new()
    for p in m.polygons:
        axis=max(range(3),key=lambda i:abs(p.normal[i]))
        for li in p.loop_indices:
            x,y,z=m.vertices[m.loops[li].vertex_index].co
            uv.data[li].uv=((y if axis==0 else x)*.81,(y if axis==2 else z)*.81)
    m.calc_loop_triangles()
    counts[name]=len(m.loop_triangles)
target=here.parent/config['web']
bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',export_yup=True,export_cameras=False,export_lights=False)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(target))
for name in parts:
    ob=bpy.data.objects[name]
    assert all(isfinite(c) for p in ob.data.vertices for c in p.co)
    assert len(ob.data.polygons)==counts[name]
    assert counts[name]<=config['sections'][name],(name,counts[name])
(here/'manifest.json').write_text(json.dumps(dict(blender=bpy.app.version_string,triangles=counts,format='GLB +Y up, UV0, named PBR materials'),indent=2))
print(counts)
