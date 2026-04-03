
# YallaPay Sudan SDK

## Installation
```bash
npm install @yallapay/sudan-sdk
```

## Usage
```ts
import YallaPay from "@yallapay/sudan-sdk";

const client = new YallaPay("API_KEY");

await client.payments.createPayment({
  amount: 100
});
```

## Publishing Steps

1. Build the package:
```bash
npm run build
```

2. Login to npm:
```bash
npm login
```

3. Publish:
```bash
npm publish --access public
```

## Notes
- Ensure package name is available
- Use semantic versioning
