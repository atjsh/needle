export type InterfaceId<T> = string & { __type: T };

export const createInterfaceId = <T>(id: string): InterfaceId<T> => id as InterfaceId<T>;

export type InnerTypesFromInterfaceIds<T extends InterfaceId<any>[]> = {
  [K in keyof T]: T[K] extends InterfaceId<infer U> ? U : never;
};

export function Injectable<I, TDependencies extends InterfaceId<any>[]>(
  id: InterfaceId<I>,
  dependencies?: [...TDependencies],
) {
  return function <T extends { new (...args: InnerTypesFromInterfaceIds<TDependencies>): I }>(
    constructor: T,
    { kind }: ClassDecoratorContext,
  ) {
    if (kind === 'class') {
      (constructor as any).__interfaceId = id;
      (constructor as any).__dependencies = dependencies || [];
      return constructor;
    }
    // TODO: should we throw exception if the kind is not 'class'?
  };
}

export class Container {
  private instances = new Map<string, any>();

  init(...classes: Function[]) {
    classes.forEach((cls: any) => {
      console.log(cls.__interfaceId);
      console.log(cls.__dependencies);
    });
  }

  get(instanceId: string) {
    return this.instances.get(instanceId);
  }
}
