# di

Simple dependency injection framework using the ES stage 3 decorators.

See the [src/index.ts](src/index.ts) for example usage and [src/dependency.ts](src/dependency.ts) for implementation.

## Key features

- Uses the new decorators standard (the TS experimental decorators are now [marked as legacy](https://devblogs.microsoft.com/typescript/announcing-typescript-5-0/#differences-with-experimental-legacy-decorators) and even though still supported, it's recommended to use the standard going forward)
- Works out-of-the-box with latest TypeScript and `esbuild`. No special build flags are necessary
- Fully type safe - ensures that the decorated `Injectable` dependencies have correct type and constructor arguments match the dependences.

## Basic usage

You define your interfaces

```ts
interface A {
  field: string;
}

interface B {
  hello(): string;
}
```

You define interface IDs

```ts
interface A {
  field: string;
}

interface B {
  hello(): string;
}
```

You create implementations and decorate them

```ts
@Injectable(A, [])
class AImpl implements A {
  field = 'value';
}

@Injectable(B, [A])
class BImpl implements B {
  #a: A;

  constructor(a: A) {
    this.#a = a;
  }

  hello() {
    return `B.hello says A.field = ${this.#a.field}`;
  }
}
```

Initialize container

```ts
const container = new Container();
container.init(AImpl, BImpl);
```

Retrieve dependency and use it

```ts
const b = container.get(B);
console.log(b.hello());
```
