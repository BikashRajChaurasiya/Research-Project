const assert = require('node:assert/strict');
const { test } = require('node:test');
const { Test } = require('@nestjs/testing');
const { HealthController } = require('../dist/src/health.controller');
const { PrismaService } = require('../dist/src/prisma/prisma.service');

async function createHealthController(queryRaw) {
  const moduleFixture = await Test.createTestingModule({
    controllers: [HealthController],
    providers: [{ provide: PrismaService, useValue: { $queryRaw: queryRaw } }],
  }).compile();
  return moduleFixture.get(HealthController);
}

test('health check reports a connected database', async () => {
  const controller = await createHealthController(async () => [
    { '?column?': 1 },
  ]);
  assert.deepEqual(await controller.check(), {
    status: 'ok',
    database: 'connected',
  });
});

test('health check reports database outages as service unavailable', async () => {
  const controller = await createHealthController(async () => {
    throw new Error('database unavailable');
  });
  await assert.rejects(controller.check(), (error) => {
    assert.equal(error.getStatus(), 503);
    assert.deepEqual(error.getResponse(), {
      status: 'unavailable',
      database: 'disconnected',
    });
    return true;
  });
});
