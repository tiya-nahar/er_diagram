import type { Plugin, Shape, ShapeLibrary } from '../types';
import { chenPlugin } from './chen';
import { crowFootPlugin } from './crowfoot';

class PluginRegistry {
  private plugins = new Map<string, Plugin>();

  registerPlugin(plugin: Plugin) {
    this.plugins.set(plugin.id, plugin);
  }

  getPlugin(id: string): Plugin | undefined {
    return this.plugins.get(id);
  }

  getShapeLibrary(pluginId: string): ShapeLibrary | undefined {
    return this.plugins.get(pluginId)?.shapeLibrary;
  }

  getShape(pluginId: string, shapeId: string): Shape | undefined {
    return this.plugins
      .get(pluginId)
      ?.shapeLibrary.shapes.find((shape) => shape.id === shapeId);
  }

  listPlugins(): Plugin[] {
    return Array.from(this.plugins.values());
  }

  getAllNodeTypes() {
    return this.listPlugins().reduce<Record<string, Shape['nodeType']>>(
      (accumulator, plugin) => {
        plugin.shapeLibrary.shapes.forEach((shape) => {
          accumulator[shape.id] = shape.nodeType;
        });

        return accumulator;
      },
      {}
    );
  }
}

export const pluginRegistry = new PluginRegistry();

pluginRegistry.registerPlugin(chenPlugin);
pluginRegistry.registerPlugin(crowFootPlugin);
