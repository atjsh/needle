export type InterfaceId<T> = string & { __type: T };

export const createInterfaceId = <T>(id: string): InterfaceId<T> => id as InterfaceId<T>;

// Takes an array of InterfaceIDs with unknown type and turn them into an array of the types that the InterfaceIds wrap
export type InnerTypesFromInterfaceIds<T extends InterfaceId<unknown>[]> = {
  [K in keyof T]: T[K] extends InterfaceId<infer U> ? U : never;
};

export function Injectable<I, TDependencies extends InterfaceId<unknown>[]>(
  id: InterfaceId<I>,
  dependencies: [...TDependencies], // TODO is it possible to set a default value so injectables without dependencies don't have to pass in empty array?
) {
  // this is the trickiest part of the whole DI framework
  // we say, this decorator takes
  // - id (the interface that the injectable implements)
  // - dependencies (list of interface ids that will be injected to constructor)
  //
  // With then we return function that ensures that the decorated class implements the id interface
  // and its constructor has arguments of same type and order as the dependencies argument to the decorator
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

type WithConstructor = { new (...args: any[]): any };
type ClassWithDependencies = { cls: WithConstructor; id: string; dependencies: string[] };

const ID_PROTO_KEY = '__interfaceId';
const DEPS_PROTO_KEY = `__dependencies`;

export class Container {
  #classes = new Map<string, ClassWithDependencies>();
  #instances = new Map<string, any>();

  init(...classes: (WithConstructor & { name: string })[]) {
    classes.forEach((cls: any) => {
      const id = cls[ID_PROTO_KEY];
      const dependencies = cls[DEPS_PROTO_KEY];

      if (!id) {
        throw new Error(`Class ${cls.name} has not been decorated with @Injectable decorator`);
      }
      this.#classes.set(id, { cls, id, dependencies });
    });

    const visited = new Set<string>();
    const sortedDependencies: ClassWithDependencies[] = [];

    // this first goes recurses through all dependencies and only then it adds the dependency from the argument
    // on the sack. Ensuring sorting where earlier dependencies are dependent on later.
    const topologicalSort = (interfaceId: string) => {
      const dependency = this.#classes.get(interfaceId)!;
      if (visited.has(interfaceId)) {
        return;
      }

      for (const d of dependency.dependencies || []) {
        topologicalSort(d);
      }
      sortedDependencies.push(dependency);
      visited.add(interfaceId);
    };

    for (const id of this.#classes.keys()) {
      topologicalSort(id);
    }

    for (const d of sortedDependencies) {
      const args = d.dependencies.map((dependencyId) => this.#instances.get(dependencyId));
      const instance = new d.cls(...args);
      this.#instances.set(d.id, instance);
    }
  }

  get<T>(id: InterfaceId<T>): T {
    if (!this.#instances.has(id)) {
      throw new Error('dependency missing');
    }
    return this.#instances.get(id) as T;
  }
}
