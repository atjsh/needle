import { Container, Injectable, createInterfaceId } from './dependency';

interface A {
  field: string;
}

interface B {
  field1: string;
}

interface C {
  field2: string;
}

const A = createInterfaceId<A>('A');
const B = createInterfaceId<B>('B');
const C = createInterfaceId<C>('C');

@Injectable(A)
class AImpl implements A {
  field = 'value';
}

@Injectable(B, [A])
class BImpl implements B {
  #a: A;

  field1 = 'val2';

  constructor(a: A) {
    this.#a = a;
  }
}

const container = new Container();
container.init(AImpl, BImpl);

// const b = container.get('B');
// console.log(b.aField);
