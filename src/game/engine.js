// What a build takes for 'phaser': only the parts the game uses. Its types still offer everything, so a new part is added here
import BlendModes from 'phaser-src/renderer/BlendModes'
import CoreEvents from 'phaser-src/core/events'
import FilterMode from 'phaser-src/textures/const'
import InputEvents from 'phaser-src/input/events'
import LoaderEvents from 'phaser-src/loader/events'
import RendererEvents from 'phaser-src/renderer/events'
import ScaleEvents from 'phaser-src/scale/events'
import ScaleModes from 'phaser-src/scale/const/SCALE_MODE_CONST'
import SceneEvents from 'phaser-src/scene/events'
import TintModes from 'phaser-src/renderer/TintModes'
import { WEBGL } from 'phaser-src/const'

// Each registers itself with the engine
import 'phaser-src/cameras/2d/CameraManager'
import 'phaser-src/events/EventEmitter'
import 'phaser-src/gameobjects/DisplayList'
import 'phaser-src/gameobjects/GameObjectCreator'
import 'phaser-src/gameobjects/GameObjectFactory'
import 'phaser-src/gameobjects/UpdateList'
import 'phaser-src/gameobjects/container/ContainerFactory'
import 'phaser-src/gameobjects/image/ImageFactory'
import 'phaser-src/gameobjects/rendertexture/RenderTextureFactory'
import 'phaser-src/input/InputPlugin'
import 'phaser-src/loader/LoaderPlugin'
import 'phaser-src/loader/filetypes/SpriteSheetFile'
import 'phaser-src/scene/ScenePlugin'

export { default as Game } from 'phaser-src/core/Game'
export { default as Scene } from 'phaser-src/scene/Scene'

export const Core = { Events: CoreEvents }
export const Input = { Events: InputEvents }
export const Loader = { Events: LoaderEvents }
export const Renderer = { Events: RendererEvents }
export const Scale = { Events: ScaleEvents, ...ScaleModes }
export const Scenes = { Events: SceneEvents }
export const Textures = { FilterMode }
export { BlendModes, TintModes, WEBGL }
