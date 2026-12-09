import test from "node:test";
import assert from "node:assert/strict";
import { createAppointment } from "../controllers/apiController.js";
import { initializeAppointmentPayment } from "../controllers/walletController.js";

test("rejects appointment requests without a verified patient portal account", async () => {
  const users = [
    undefined,
    { role: "admin", isVerified: true },
    { role: "user", isVerified: false },
  ];

  for (const user of users) {
    const response = {
      statusCode: null,
      body: null,
      status(statusCode) {
        this.statusCode = statusCode;
        return this;
      },
      json(body) {
        this.body = body;
        return this;
      },
    };

    await createAppointment({ user, body: {}, get: () => undefined }, response, (error) => {
      throw error;
    });

    test("first appointment Paystack checkout still requires a verified patient portal account", async () => {
      const users = [
        undefined,
        { role: "admin", isVerified: true },
        { role: "user", isVerified: false },
      ];

      for (const user of users) {
        const response = {
          statusCode: null,
          body: null,
          status(statusCode) {
            this.statusCode = statusCode;
            return this;
          },
          json(body) {
            this.body = body;
            return this;
          },
        };

        await initializeAppointmentPayment(
          { user, body: {}, get: () => undefined },
          response,
          (error) => { throw error; }
        );

        assert.equal(response.statusCode, 403);
        assert.match(response.body.message, /verified patient portal account/i);
      }
    });

    assert.equal(response.statusCode, 403);
    assert.match(response.body.message, /verified patient portal account/i);
  }
});
