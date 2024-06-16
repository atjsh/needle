import { BrandedInstance, Container, Injectable, brandInstance, createInterfaceId } from './dependency';

describe('Container', () => {
  interface A {
    a(): string;
  }

  interface B {
    b(): string;
  }

  interface C {
    c(): string;
  }

  const A = createInterfaceId<A>('A');
  const B = createInterfaceId<B>('B');
  const C = createInterfaceId<C>('C');

  @Injectable(A, [])
  class AImpl implements A {
    a = () => 'a';
  }

  @Injectable(B, [A])
  class BImpl implements B {
    #a: A;

    constructor(a: A) {
      this.#a = a;
    }

    b = () => `B(${this.#a.a()})`;
  }

  @Injectable(C, [A, B])
  class CImpl implements C {
    #a: A;
    #b: B;

    constructor(a: A, b: B) {
      this.#a = a;
      this.#b = b;
    }

    c = () => `C(${this.#b.b()}, ${this.#a.a()})`;
  }

  let container: Container;

  beforeEach(() => {
    container = new Container();
  });

  describe('addInstances', () => {
    const O = createInterfaceId<object>('object');

    it('fails if the instance is not branded', () => {
      expect(() => container.addInstances({ say: 'hello' } as BrandedInstance<object>)).toThrow(
        /invoked without branded object/,
      );
    });

    it('fails if the instance is already present', () => {
      const a = brandInstance(O, { a: 'a' });
      const b = brandInstance(O, { b: 'b' });
      expect(() => container.addInstances(a, b)).toThrow(/this ID is already in the container/);
    });

    it('adds instance', () => {
      const instance = { a: 'a' };
      const a = brandInstance(O, instance);
      container.addInstances(a);

      expect(container.get(O)).toBe(instance);
    });
  });

  describe('init', () => {
    it('can initialize three instances A,B,C', () => {
      container.init(AImpl, BImpl, CImpl);

      const cInstance = container.get(C);
      expect(cInstance.c()).toBe('C(B(a), a)');
    });

    it('detects duplicate ids', () => {
      @Injectable(A, [])
      class AImpl2 implements A {
        a = () => 'hello';
      }

      expect(() => container.init(AImpl, AImpl2)).toThrow(
        /The following interface IDs were used multiple times 'A' \(classes: AImpl,AImpl2\)/,
      );
    });

    it('detects duplicate id with pre-existing instance', () => {
      const aInstance = new AImpl();
      const a = brandInstance(A, aInstance);
      container.addInstances(a);
      expect(() => container.init(AImpl)).toThrow(/classes are clashing/);
    });

    it('detects missing dependencies', () => {
      expect(() => container.init(BImpl)).toThrow(/Class BImpl \(interface B\) depends on interfaces \[A]/);
    });

    it('it uses existing instances as dependencies', () => {
      const aInstance = new AImpl();
      const a = brandInstance(A, aInstance);
      container.addInstances(a);

      container.init(BImpl);

      expect(container.get(B).b()).toBe('B(a)');
    });

    it("detects classes what aren't decorated with @Injectable", () => {
      class AImpl2 implements A {
        a = () => 'hello';
      }

      expect(() => container.init(AImpl2)).toThrow(/Classes \[AImpl2] are not decorated with @Injectable/);
    });

    it('detects circular dependencies', () => {
      @Injectable(A, [C])
      class ACircular implements A {
        a = () => 'hello';

        constructor(c: C) {
          c;
        }
      }

      expect(() => container.init(ACircular, BImpl, CImpl)).toThrow(
        /Circular dependency detected between interfaces \(A,C\), starting with 'A' \(class: ACircular\)./,
      );
    });
  });

  describe('get', () => {
    it('returns an instance of the interfaceId', () => {
      container.init(AImpl);

      expect(container.get(A)).toBeInstanceOf(AImpl);
    });
    it('throws an error for missing dependency', () => {
      container.init();

      expect(() => container.get(A)).toThrow(/Instance for interface 'A' is not in the container/);
    });
  });
});
