import supertest from 'supertest';
import { expect } from 'chai';
import app from 'server';
import { config } from 'config/config';

const SERVER_PORT = 9996;

/**
 * Sets an environment variable, or removes it when the value is undefined
 * (assigning undefined would store the string "undefined").
 */
const setEnv = (name: string, value: string | undefined) => {
  if (value === undefined) {
    delete process.env[name];
  } else {
    process.env[name] = value;
  }
};

describe('Catalog key enforcement on write routes', () => {
  let server: any;
  const previousFlag = process.env.ALLOW_UNAUTHENTICATED_WRITES;
  const previousNodeEnv = process.env.NODE_ENV;
  const previousCatalogKey = config.auth.catalogKey;
  const TEST_CATALOG_KEY = 'test-catalog-key-0123456789';

  before(async () => {
    config.auth.catalogKey = TEST_CATALOG_KEY;
    server = await app.startServer(config.mongo.testUrl);
    await new Promise((resolve) => server.listen(SERVER_PORT, resolve));
  });

  afterEach(() => {
    setEnv('ALLOW_UNAUTHENTICATED_WRITES', previousFlag);
    setEnv('NODE_ENV', previousNodeEnv);
  });

  after(() => {
    config.auth.catalogKey = previousCatalogKey;
    server.close();
  });

  it('rejects a write without key even when NODE_ENV is development', async () => {
    process.env.ALLOW_UNAUTHENTICATED_WRITES = 'false';
    process.env.NODE_ENV = 'development';
    const response = await supertest(app.router).post('/contracts/').send({});
    expect(response.status).to.equal(401);
  });

  it('rejects a write with a wrong key', async () => {
    process.env.ALLOW_UNAUTHENTICATED_WRITES = 'false';
    const response = await supertest(app.router)
      .post('/contracts/')
      .set('x-ptx-catalog-key', 'wrong-key')
      .send({});
    expect(response.status).to.equal(401);
  });

  it('lets a write with the right key through the key check', async () => {
    process.env.ALLOW_UNAUTHENTICATED_WRITES = 'false';
    const response = await supertest(app.router)
      .post('/contracts/')
      .set('x-ptx-catalog-key', TEST_CATALOG_KEY)
      .send({});
    expect(response.status).to.not.equal(401);
  });

  it('ignores the opt-in flag in production', async () => {
    process.env.ALLOW_UNAUTHENTICATED_WRITES = 'true';
    process.env.NODE_ENV = 'production';
    const response = await supertest(app.router).post('/contracts/').send({});
    expect(response.status).to.equal(401);
  });
});
