import { describe, it, expect } from "vitest";
import { EscrowPayment } from "../payment";

describe("EscrowPayment", () => {
  const payment = new EscrowPayment();

  describe("calculateFee", () => {
    it("should calculate 10% platform fee", () => {
      const result = payment.calculateFee(100);
      expect(result.fee).toBe(10);
      expect(result.income).toBe(90);
    });

    it("should calculate fee for large amounts", () => {
      const result = payment.calculateFee(10000);
      expect(result.fee).toBe(1000);
      expect(result.income).toBe(9000);
    });

    it("should calculate fee for small amounts", () => {
      const result = payment.calculateFee(1);
      expect(result.fee).toBe(0.1);
      expect(result.income).toBe(0.9);
    });

    it("should calculate fee for zero amount", () => {
      const result = payment.calculateFee(0);
      expect(result.fee).toBe(0);
      expect(result.income).toBe(0);
    });

    it("should round to 2 decimal places", () => {
      const result = payment.calculateFee(33.33);
      expect(result.fee).toBe(3.33);
      expect(result.income).toBe(30);
    });

    it("should ensure fee + income equals amount", () => {
      const amounts = [50, 99.99, 1234.56, 0.01];
      for (const amount of amounts) {
        const { fee, income } = payment.calculateFee(amount);
        expect(Math.round((fee + income) * 100) / 100).toBe(amount);
      }
    });
  });
});
