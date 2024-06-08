import { groupBy } from './group_by';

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

type WithConstructor = { new (...args: any[]): any; name: string };
type ClassWithDependencies = { cls: WithConstructor; id: string; dependencies: string[] };

type Validator = (cwds: ClassWithDependencies[]) => void;

/* ensures all classes have been decorated with @Injectable */
const allClassesAreDecorated: Validator = (cwds) => {
  const undecorated = cwds.filter((cwd) => !cwd.id).map((cwd) => cwd.cls.name);
  if (undecorated.length) {
    throw new Error(`Classes [${undecorated}] are not decorated with @Injectable.`);
  }
};

/** ensures that only one interface ID implementation is present */
const interfaceUsedOnlyOnce: Validator = (cwds) => {
  const groupedById = groupBy(cwds, (cwd) => cwd.id);
  if (Object.entries(groupedById).every(([, groupedCwds]) => groupedCwds.length === 1)) {
    return;
  }

  const messages = Object.entries(groupedById).map(
    ([id, groupedCwds]) => `'${id}' (classes: ${groupedCwds.map((cwd) => cwd.cls.name).join(',')})`,
  );
  throw new Error(`The following interface IDs were used multiple times ${messages.join(',')}`);
};

/** throws an error if any class depends on an interface that is not available */
const dependenciesArePresent: Validator = (cwds) => {
  const allIds = new Set(cwds.map((cwd) => cwd.id));
  const cwsWithUnmetDeps = cwds.filter((cwd) => !cwd.dependencies.every((d) => allIds.has(d)));
  if (cwsWithUnmetDeps.length == 0) {
    return;
  }
  const messages = cwsWithUnmetDeps.map((cwd) => {
    const unmetDeps = cwd.dependencies.filter((d) => !allIds.has(d));
    return `Class ${cwd.cls.name} (interface ${cwd.id}) depends on interfaces [${unmetDeps}] that weren't added to the init method.`;
  });
  throw new Error(messages.join('\n'));
};

/** uses depth first search to find out if the classes have circular dependency */
const noCircularDependencies: Validator = (cwds) => {
  const visited = new Set<string>();
  const inStack = new Set<string>();

  const hasCircularDependency = (id: string): boolean => {
    visited.add(id);
    inStack.add(id);

    const cwd = cwds.find((c) => c.id === id)!;

    for (const dependencyId of cwd.dependencies) {
      if (!visited.has(dependencyId)) {
        if (hasCircularDependency(dependencyId)) {
          return true;
        }
      } else if (inStack.has(dependencyId)) {
        return true;
      }
    }

    inStack.delete(id);
    return false;
  };

  for (const cwd of cwds) {
    if (hasCircularDependency(cwd.id)) {
      throw new Error(`Circular dependency detected for interface '${cwd.id}' (class: ${cwd.cls.name}).`);
    }
  }
};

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

  init(...classes: WithConstructor[]) {
    const classesWithDeps: ClassWithDependencies[] = classes.map((cls: any) => {
      const id = cls[ID_PROTO_KEY];
      const dependencies = cls[DEPS_PROTO_KEY];
      return { cls, id, dependencies };
    });

    const validators: Validator[] = [
      allClassesAreDecorated,
      interfaceUsedOnlyOnce,
      dependenciesArePresent,
      noCircularDependencies,
    ];
    validators.forEach((v) => v(classesWithDeps));

    // Index classes by their interface id
    classesWithDeps.forEach((cwd) => {
      this.#classes.set(cwd.id, cwd);
    });

    // Topological sort
    const visited = new Set<string>();
    const sortedClasses: ClassWithDependencies[] = [];
    // this first goes recurses through all dependencies and only then it adds the dependency from the argument
    // on the sack. Ensuring sorting where earlier dependencies are dependent on later.
    const topologicalSort = (interfaceId: string) => {
      const cwd = this.#classes.get(interfaceId)!;
      if (visited.has(interfaceId)) {
        return;
      }

      for (const d of cwd.dependencies || []) {
        topologicalSort(d);
      }
      sortedClasses.push(cwd);
      visited.add(interfaceId);
    };

    for (const id of this.#classes.keys()) {
      topologicalSort(id);
    }

    // Create instances in topological order
    for (const cwd of sortedClasses) {
      const args = cwd.dependencies.map((dependencyId) => this.#instances.get(dependencyId));
      const instance = new cwd.cls(...args);
      this.#instances.set(cwd.id, instance);
    }
  }

  get<T>(id: InterfaceId<T>): T {
    if (!this.#instances.has(id)) {
      throw new Error(`Instance for interface '${id}' is not in the container.`);
    }
    return this.#instances.get(id) as T;
  }
}
