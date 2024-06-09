import { Container, Injectable, createInterfaceId } from './dependency';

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

    it('detects missing dependencies', () => {
      expect(() => container.init(BImpl)).toThrow(/Class BImpl \(interface B\) depends on interfaces \[A]/);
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

        constructor(c: C) {}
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
