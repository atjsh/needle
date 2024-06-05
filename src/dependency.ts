export function Injectable(instanceId: string) {
  return function <T extends Function>(value: T, { kind }: ClassDecoratorContext) {
    if (kind === 'class') {
      (value as any).__instanceId = instanceId;
      return value;
    }
  };
}

// export function Injectable(instanceId: string) {
//   return function (target: Function) {
//     target.prototype.__instanceId = instanceId;
//   };
// }

export function Inject(instanceId: string) {
  return function (target: Object, propertyKey: string, parameterIndex: number) {
    (target as any)[`__inject_${parameterIndex}`] = instanceId;
    if (!(target as any)[`__dependencies`]) {
      (target as any)[`__dependencies`] = [];
    }
    (target as any)[`__dependencies`].push(instanceId);
  };
}

export class Container {
  private instances = new Map<string, any>();

  init(...classes: Function[]) {
    classes.forEach((cls) => {
      console.log(cls.name);
      console.log((cls as any).__dependencies);
      // const instance = new cls();
      // const instanceId = instance.__instanceId;
      // this.instances.set(instanceId, instance);
      //
      // const injectIds = Object.keys(cls.prototype)
      //   .filter(key => key.startsWith('__inject_'))
      //   .map(key => cls.prototype[key]);
      //
      // injectIds.forEach((injectId, index) => {
      //   const dependency = this.instances.get(injectId);
      //   const propertyKey = `__inject_${index}`;
      //   instance[propertyKey] = dependency;
      // });
    });
  }

  get(instanceId: string) {
    return this.instances.get(instanceId);
  }
}
