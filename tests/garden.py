"""Walk, shoulder and close views with matching cameras across builds."""
import os,sys,json,base64
from pathlib import Path
from playwright.sync_api import sync_playwright
from frames import chrome_args,configure
views={
 'shelfside':([48.825,1.84,-17.311],[69.64,10.46,-15.4],57),
 'shelffar':([13.172,1.716,-31.728],[69.64,8.7,-15.86],39),
 'ledge':([57.212,8.727,-3.163],[69.72,12.102,-16.5],57),
 'iceapproach':([71.655,11.926,-2.781],[71.426,12.692,-8.673],57),
 'rime':([67.879,14.369,-13.394],[65.144,15.073,-15.684],53),
 'deckedge':([78.843,14.349,-16.063],[74.689,12.4,-18.9],62),
 'bankshade':([-19.73,1.713,20.649],[-17.617,2.309,17.384],58),
 'nectar':([1.423,4.715,4.334],[1.64,4.861,2.064],37),
 'dbl':([27.927,2.56,1.987],[29.846,3.332,.893],36),
 'dockpeach':([-28.807,1.701,9.167],[-30.609,2.745,11.569],68),
 'curve':([-31.651,1.616,1.387],[-30.68,2.933,-1.3],63),
 'veranda':([-6.511,1.663,36.63],[-8.642,2.92,38.68],63),
 'twilight':([13.929,1.68,-18.57],[17.229,4.12,-27.17],58),
 'moon':([-3.86,1.69,9.86],[-.56,5.09,1.26],51),
 'filter':([-19.521,1.678,-6.63],[-16.221,5.078,-15.23],42),
 'passlight':([70.422,11.875,-2.745],[73.722,14.035,-11.345],58),
 'ridgeview':([68.491,11.345,-1.36],[32.6,1.62,9.4],55),
 'tile':([-24.57,2.637,28.2],[-21.27,6.037,19.6],54),
 'lanterns':([.12,1.68,23.08],[2.4,4.06,14.7],64),
 'courtyard':([.7,1.68,-6.05],[-.6,3.77,-11.5],68),
 'overlook':([-37.06,22.83,62.51],[.12,4.88,6.91],50),
 'street':([-.24,1.673,37.41],[1.71,3.03,44.99],58),
 'apricot':([-5.731,1.656,9.053],[-1.262,6.846,-2.338],49),
 'pink':([-6.45,1.63,-3.30],[-7.11,.566,-4.71],43),
 'cupped':([-6.63,.966,-3.62],[-6.83,.646,-4.16],41),
 'raised':([-5.116,.894,-4.64],[-6.96,.558,-4.83],34),
 'gold':([5.49,1.663,-4.074],[6.88,.641,-5.09],49),
 'copper':([6.45,1.56,1.04],[7.66,.654,2.32],44),
 'russet':([-6.13,1.576,2.97],[-7.73,.55,2.83],45),
 'side':([6.28,.824,-3.43],[6.77,.662,-4.82],34),
 'plaza':([3.639,1.61,-2.027],[-5.99,.994,-4.444],64),
 'beds':([.63,1.615,6.346],[-4.88,.612,-3.247],61),
 'mango':([26.11,1.613,12.14],[30,2.84,9.5],61),
 'grove':([26.46,1.68,5.18],[30.63,2.48,6.13],64),
 'root':([-17.102,1.61,19.71],[-17.8,.847,17.9],53),
 'orchard':([-14.409,1.602,-6.361],[-17.592,3.35,-11.5],59),
 'mangoclose':([-16.216,1.612,-11.105],[-17.62,.579,-11.54],48),
 'shoots':([-15.411,3.791,-10.018],[-17.439,5.415,-12.395],51),
 'banyan':([-14.167,1.618,-25.512],[-17.53,3.539,-27.7],61),
 'fig':([-16.827,1.619,-26.312],[-17.586,2.557,-27.423],50),
 'longan':([-13.979,1.685,-17.914],[-17.31,4.47,-19.73],64),
 'banana':([-14.994,1.61,-33.82],[-17.721,2.324,-34.659],71),
 'bananas':([-18.1,1.513,-34.159],[-17.44,2.565,-35.11],61),
 'banana2':([30.627,1.612,17.302],[33,2.39,19],67),
 'path':([13.578,1.603,-25.617],[20,.266,-23.835],68),
 'hillgrain':([37.241,2.284,-25.612],[45.142,.873,-25.027],56),
 'rows':([28.391,1.91,-19.317],[29.927,.77,-22.269],64),
 'terraces':([17.896,3.082,-31.434],[37.612,1.323,-20.512],62),
 'paddy':([14.023,1.592,-13.621],[18,.486,-14.23],52),
 'grain':([16.441,.912,-18.221],[17.67,.796,-18.823],46),
 'country':([20.566,1.562,17.474],[21.009,.27,20.194],56),
 'shade':([-15.341,.611,-12.423],[-16.772,.133,-11.847],48),
 'shelf':([-25.604,1.229,14.924],[-26.801,.384,14.004],49),
 'bud':([-26.361,.649,14.533],[-26.861,.337,14.019],39),
 'silk':([-26.326,.586,10.207],[-26.665,.383,9.61],43),
 'pond':([41.974,2.021,14.958],[41.782,.248,12.414],62),
 'slip':([40.796,.663,12.089],[41.72,.328,12.6],44),
 'floating':([-25.13,.452,12.566],[-24.081,.244,14.106],54),
 'lotus':([-24.001,.673,12.443],[-26.031,.196,14.948],62),
 'bank2':([-19.505,1.635,20.44],[-23.451,-.044,15.214],56),
 'bridge':([-17.837,1.621,6.041],[-24.5,2.187,6],66),
 'tree':([4.783,1.625,6.967],[.01,5.416,-.4],64),
 'tree2':([-5.35,1.629,-6.38],[0,4.009,-.4],61),
 'grove2':([33.184,1.601,7.818],[36.533,3.952,11.688],67),
 'flank':([-18.429,1.611,23.371],[-17.075,2.049,17.006],61),
 'bamboo':([-12.672,1.615,28.39],[-15.49,2.18,29.66],59),
 'stems':([2.858,3.928,3.377],[1.192,4.206,2.177],44),
 'canopy':([6.355,5.688,3.367],[3.747,6.511,2.722],56),
 'orchard2':([26.169,1.673,-2.457],[31.01,2.697,.1],65),
 'pot':([-3.215,1.41,8.514],[-3.817,.751,9.673],43),
 'baskets':([3.87,1.62,15.415],[5.687,1.546,15.735],52),
 'budshop':([4.417,1.711,15.277],[5.173,1.916,15.212],47),
 'village':([-.488,1.616,9.676],[0,2.675,-.4],64),
 'peach':([27.995,1.633,2.435],[31,2.347,.1],52),
 'bough':([1.225,2.785,2.186],[1.041,4.337,.373],42),
 'rice':([17.087,1.6,-12.95],[22.642,1.46,-17.096],54),
 'west':([-17.44,1.66,17.534],[-22.01,.473,17.936],66),
 'east':([-29.71,1.669,11.85],[-22.42,.556,15.718],65),
 'ford':([-17.622,1.61,21.606],[-24.506,.024,19.87],61),
 'reeds':([-29.149,.816,13.986],[-27.117,.166,10.532],52),
 'river':([-20.84,1.619,12.954],[-24.64,.195,20.184],59),
 'island':([-24.469,2.646,31.32],[-23.23,.105,17.39],59),
 'northbank':([-26.38,1.642,-18.43],[-21.52,.246,-13.25],54),
 'bank':([-23.347,1.551,21.443],[-21.38,.547,17.569],65),
 'rinds':([-4.13,1.769,16.127],[-4.645,1.28,16.046],43),
 'scan':([-4.26,1.812,15.031],[-4.514,1.343,15.06],49),
 'lemon':([-4.112,1.626,16.099],[-4.592,1.335,16.022],36),
 'watermelon':([-3.881,1.601,17.062],[-4.73,1.347,17.124],49),
 'buffet':([-3.57,2.239,46.724],[-3.886,1.684,47.464],53),
 'stalls':([-2.581,1.63,14.587],[-5.322,1.469,16.68],61),
 'fruit':([-3.494,1.681,15.95],[-4.822,1.433,15.994],56),
 'stack':([-4.011,1.43,15.343],[-4.811,1.229,15.297],46),
 'altar':([-.311,1.619,-14.232],[.4,1.13,-16.44],48),
 'plot':([-.001,3.87,33.64],[.23,.88,44.42],53),
}
out=Path(os.environ['LANGZEN_EVIDENCE']);out.mkdir(exist_ok=True,parents=True)
with sync_playwright() as pw:
    b=pw.chromium.launch(channel='chrome',headless=True,args=chrome_args())
    page=b.new_page(viewport=dict(width=1100,height=720))
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text[:300]) if m.type=='error' else None)
    configure(page)
    page.goto(os.getenv('LANGZEN_BASE','http://127.0.0.1:4197/')+'?view=market',wait_until='domcontentloaded')
    page.wait_for_function("window.__LANG_ZEN__?.ready||document.body.classList.contains('is-error')",timeout=180000)
    if not page.evaluate('!!window.__LANG_ZEN__?.ready'):
        print(errors);raise RuntimeError(page.locator('body').inner_text()[:600])
    ev=page.evaluate
    ev("""()=>{
      const h=window.h=window.__LANG_ZEN__;if(h.mode==='explore')h.exitExplore();
      h.controls.enabled=false;
      let t=1,update=h.world.update;
      h.world.update=()=>update(t+=1/30,1/30);
      const g=h.renderer;g.info.autoReset=false;
      window.capture=([eye,aim,angle])=>{
        const c=h.camera;c.position.fromArray(eye);c.fov=angle;c.updateProjectionMatrix();c.lookAt(...aim);
        g.info.reset();window.renderOnce();
        return {frame:g.domElement.toDataURL().split(',')[1],tri:g.info.render.triangles,calls:g.info.render.calls,
          air:h.getStats().air,rice:h.scene.userData.rice,turf:h.scene.userData.meadow||null,detail:h.scene.userData.botany?.report||null};
      }
    }""")
    result={}
    print('sky',ev('h.scene.userData.twilight'))
    print('field',ev('h.scene.userData.landscape'))
    (out/'pond.json').write_text(json.dumps(ev('h.scene.userData.lotus'),indent=2),encoding='utf8')
    forest=ev("h.scene.userData.forest");(out/'forest.json').write_text(json.dumps(forest,ensure_ascii=False,indent=2),encoding="utf8")
    if forest:
        near=sorted([q for q in forest['plants'] if q['kind']=='Quất'],key=lambda q:abs(q['x']+17.8)+abs(q['z']-20))
        for a,q in enumerate(near):
            x,z=q['x'],q['z']
            views['quat'+str(a)]=([x-1.646,1.585,z+1.831],[x,1.213,z],54)
            views['rind'+str(a)]=([x-.897,1.423,z+.841],[x,1.464,z],46)
    if forest: print('forest',{k:v for k,v in forest.items() if k!='plants'})
    for name in (sys.argv[1:] or views):
        data=ev('v=>capture(v)',views[name])
        img=base64.b64decode(data.pop('frame'))
        assert len(img)>50000,(name,len(img))
        (out/(name+'.png')).write_bytes(img)
        result[name]=data;print(name,data)
    (out/'garden.json').write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding="utf8")
    print('issues',errors);assert not errors
    b.close()
