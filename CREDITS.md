# Artwork and credits

The village uses original procedural geometry and animation, Blender meshes, locally stored character and material atlases and the procedural soundscape supplied with the project. The faces are fictional. The atlases were generated for this village and mapped to the models. The spoken dialogue is represented through Vietnamese text and facial animation.

## Runtime and typefaces

- [Three.js](https://threejs.org/) is distributed under the [MIT license](public/licenses/three-MIT.txt).
- [Be Vietnam Pro](https://github.com/bettergui/BeVietnamPro) and [Cormorant Garamond](https://github.com/CatharsisFonts/Cormorant) use the SIL Open Font License 1.1. The notices for [Be Vietnam Pro](public/licenses/bevietnampro-OFL.txt) and [Cormorant](public/licenses/cormorantgaramond-OFL.txt) accompany the font files and are embedded in the offline edition.

## Scanned material and model sources

The following [Poly Haven assets are available under CC0](https://polyhaven.com/license). The project includes processed game assets, with lower polygon counts or packed texture channels where applicable.

| Use | Source assets |
| --- | --- |
| Ground and timber | [Rock Ground 02](https://polyhaven.com/a/rock_ground_02), [Weathered Brown Planks](https://polyhaven.com/a/weathered_brown_planks) |
| River rocks | [Rock Moss Set 01](https://polyhaven.com/a/rock_moss_set_01) |
| Garden soil and trees | [Forest Ground 04](https://polyhaven.com/a/forest_ground_04), [Tree Bark 03](https://polyhaven.com/a/tree_bark_03) |
| Market fruit | [Lemon](https://polyhaven.com/a/lemon), [Food Pomegranate 01](https://polyhaven.com/a/food_pomegranate_01) |

[Stone and timber manifest](models/scans.json) · [Garden manifest](models/garden-scans.json)

The exported glTF files and texture maps are ready to use. Re-running a scan conversion script also needs its raw inputs at the paths in the corresponding manifest. The raw download cache is excluded from the distribution.

## Editing a model

Open the matching Blender file in `models/` to inspect its parts. Work on a copy before running the Python generators, which write new Blender files and exports. The browser assembles the full village from these kits and procedural geometry. The individual Blender files contain the parts, not a complete scene.
