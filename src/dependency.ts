export type InterfaceId<T> = string & { __type: T };

/**
 * Creates a runtime identifier of an interface used for dependency injection.
 *
 * The identifier has to be unique across the whole system.
 */
// TODO maybe we can add a random string to the ID to ensure uniqueness
export const createInterfaceId = <T>(id: string): InterfaceId<T> => id as InterfaceId<T>;

/*
 * Takes an array of InterfaceIDs with unknown type and turn them into an array of the types that the InterfaceIds wrap
 *
 * e.g. `UnwrapInterfaceIds<[InterfaceId<string>, InterfaceId<number>]>` equals to `[string, number]`
 *
 * this type is used to enforce dependency types in the constructor of the injected class
 */
type UnwrapInterfaceIds<T extends InterfaceId<unknown>[]> = {
  [K in keyof T]: T[K] extends InterfaceId<infer U> ? U : never;
};

const ID_PROTO_KEY = '__interfaceId';
const DEPS_PROTO_KEY = `__dependencies`;

/**
 * Decorate your class with @Injectable(id, dependencies)
 * param id = InterfaceId of the interface implemented by your class (use createInterfaceId to create one)
 * param dependencies = List of InterfaceIds that will be injected into class' constructor
 */
export function Injectable<I, TDependencies extends InterfaceId<unknown>[]>(
  id: InterfaceId<I>,
  dependencies: [...TDependencies], // we can add  `| [] = [],` to make dependencies optional, but the type checker messages are quite cryptic when the decorated class has some constructor arguments
) {
  // this is the trickiest part of the whole DI framework
  // we say, this decorator takes
  // - id (the interface that the injectable implements)
  // - dependencies (list of interface ids that will be injected to constructor)
  //
  // With then we return function that ensures that the decorated class implements the id interface
  // and its constructor has arguments of same type and order as the dependencies argument to the decorator
  return function <T extends { new (...args: UnwrapInterfaceIds<TDependencies>): I }>(
    constructor: T,
    { kind }: ClassDecoratorContext,
  ) {
    if (kind === 'class') {
      (constructor as any)[ID_PROTO_KEY] = id;
      (constructor as any)[DEPS_PROTO_KEY] = dependencies || [];
      return constructor;
    }
    // TODO: should we throw exception if the kind is not 'class'?
  };
}

type WithConstructor = { new (...args: any[]): any };
type ClassWithDependencies = { cls: WithConstructor; id: string; dependencies: string[] };

/**
 * Container is responsible for initializing a dependency tree.
 *
 * It receives a list of classes decorated with the `@Injectable` decorator
 * and it constructs instances of these classes in an order that ensures class' dependencies
 * are initialized before the class itself.
 */
export class Container {
  #classes = new Map<string, ClassWithDependencies>();
  #instances = new Map<string, any>();

  init(...classes: (WithConstructor & { name: string })[]) {
    // For now, we don't support two implementations of the same interface
    const ids = classes.map((c: any) => c[ID_PROTO_KEY]);
    const duplicateIds = ids.filter((id, index) => ids.indexOf(id) !== index);
    if (duplicateIds.length) {
      throw new Error(`The following interface Ids were used multiple times ${duplicateIds}`);
    }

    // Index classes by their interface id
    classes.forEach((cls: any) => {
      const id = cls[ID_PROTO_KEY];
      const dependencies = cls[DEPS_PROTO_KEY];

      if (!id) {
        throw new Error(`Class ${cls.name} has not been decorated with @Injectable decorator`);
      }
      this.#classes.set(id, { cls, id, dependencies });
    });

    // Topological sort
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

    // Create instances in topological order
    for (const d of sortedDependencies) {
      const missingDeps = d.dependencies.filter((dependencyId) => !this.#instances.has(dependencyId));
      if (missingDeps.length) {
        throw new Error(
          `Class ${d.cls.name} (interface ${d.id}) relies on dependencies ${missingDeps} that missing in the container. ~dd those dependencies to fix this error.`,
        );
      }
      const args = d.dependencies.map((dependencyId) => this.#instances.get(dependencyId));
      const instance = new d.cls(...args);
      this.#instances.set(d.id, instance);
    }
  }

  get<T>(id: InterfaceId<T>): T {
    if (!this.#instances.has(id)) {
      throw new Error(`Instance for interface ${id} is not in the container.`);
    }
    return this.#instances.get(id) as T;
  }
}
