import { Container, Injectable } from './dependency';

interface A {
  field: string;
}

@Injectable('A')
class AImpl implements A {
  field = 'value';
}

// @Injectable('B')
// class BImpl {
//   aField: string;
//
//   constructor(@Inject('A') a: A) {
//     this.aField = a.field;
//   }
// }

const container = new Container();
container.init(AImpl);

// const b = container.get('B');
// console.log(b.aField);
