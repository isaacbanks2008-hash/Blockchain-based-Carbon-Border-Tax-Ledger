import { describe, it, expect, beforeEach } from "vitest";
import { stringUtf8CV, uintCV, buffCV, principalCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_SHIPMENT_ID = 101;
const ERR_INVALID_PRODUCT_TYPE = 102;
const ERR_INVALID_QUANTITY = 103;
const ERR_INVALID_CO2_FOOTPRINT = 104;
const ERR_INVALID_DOCUMENT_HASH = 105;
const ERR_INVALID_ORIGIN = 106;
const ERR_INVALID_DESTINATION = 107;
const ERR_INVALID_EMISSION_UNIT = 113;
const ERR_INVALID_CURRENCY = 114;
const ERR_SUBMISSION_ALREADY_EXISTS = 109;
const ERR_SUBMISSION_NOT_FOUND = 110;
const ERR_INVALID_STATUS = 111;
const ERR_USER_REGISTRY_NOT_SET = 112;
const ERR_MAX_SUBMISSIONS_EXCEEDED = 117;
const ERR_INVALID_UPDATE_PARAM = 115;
const ERR_INVALID_IMPORTER = 118;
const ERR_INVALID_EXPORTER = 119;

interface Submission {
  shipmentId: string;
  productType: string;
  quantity: number;
  co2Footprint: number;
  documentHash: Uint8Array;
  origin: string;
  destination: string;
  timestamp: number;
  submitter: string;
  emissionUnit: string;
  currency: string;
  status: string;
  importer: string;
  exporter: string;
}

interface SubmissionUpdate {
  updateCo2Footprint: number;
  updateQuantity: number;
  updateTimestamp: number;
  updater: string;
  updateStatus: string;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class EmissionSubmissionMock {
  state: {
    nextSubmissionId: number;
    maxSubmissions: number;
    submissionFee: number;
    userRegistryContract: string | null;
    submissions: Map<number, Submission>;
    submissionUpdates: Map<number, SubmissionUpdate>;
    submissionsByShipment: Map<string, number>;
  } = {
    nextSubmissionId: 0,
    maxSubmissions: 100000,
    submissionFee: 500,
    userRegistryContract: null,
    submissions: new Map(),
    submissionUpdates: new Map(),
    submissionsByShipment: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  userRoles: Map<string, string> = new Map([["ST1TEST", "importer"]]);
  stxTransfers: Array<{ amount: number; from: string; to: string | null }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextSubmissionId: 0,
      maxSubmissions: 100000,
      submissionFee: 500,
      userRegistryContract: null,
      submissions: new Map(),
      submissionUpdates: new Map(),
      submissionsByShipment: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.userRoles = new Map([["ST1TEST", "importer"]]);
    this.stxTransfers = [];
  }

  getUserRole(user: string): Result<string> {
    const role = this.userRoles.get(user);
    return role ? { ok: true, value: role } : { ok: false, value: "" };
  }

  setUserRegistryContract(contractPrincipal: string): Result<boolean> {
    if (contractPrincipal === "SP000000000000000000002Q6VF78") {
      return { ok: false, value: false };
    }
    if (this.state.userRegistryContract !== null) {
      return { ok: false, value: false };
    }
    this.state.userRegistryContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setSubmissionFee(newFee: number): Result<boolean> {
    if (!this.state.userRegistryContract) return { ok: false, value: false };
    this.state.submissionFee = newFee;
    return { ok: true, value: true };
  }

  submitEmission(
    shipmentId: string,
    productType: string,
    quantity: number,
    co2Footprint: number,
    documentHash: Uint8Array,
    origin: string,
    destination: string,
    emissionUnit: string,
    currency: string,
    importer: string,
    exporter: string
  ): Result<number> {
    if (this.state.nextSubmissionId >= this.state.maxSubmissions) return { ok: false, value: ERR_MAX_SUBMISSIONS_EXCEEDED };
    if (!shipmentId || shipmentId.length > 100) return { ok: false, value: ERR_INVALID_SHIPMENT_ID };
    if (!productType || productType.length > 50) return { ok: false, value: ERR_INVALID_PRODUCT_TYPE };
    if (quantity <= 0) return { ok: false, value: ERR_INVALID_QUANTITY };
    if (co2Footprint <= 0) return { ok: false, value: ERR_INVALID_CO2_FOOTPRINT };
    if (documentHash.length !== 32) return { ok: false, value: ERR_INVALID_DOCUMENT_HASH };
    if (!origin || origin.length > 100) return { ok: false, value: ERR_INVALID_ORIGIN };
    if (!destination || destination.length > 100) return { ok: false, value: ERR_INVALID_DESTINATION };
    if (!["kgCO2e", "tCO2e"].includes(emissionUnit)) return { ok: false, value: ERR_INVALID_EMISSION_UNIT };
    if (!["STX", "USD", "EUR"].includes(currency)) return { ok: false, value: ERR_INVALID_CURRENCY };
    if (importer === "SP000000000000000000002Q6VF78") return { ok: false, value: ERR_INVALID_IMPORTER };
    if (exporter === "SP000000000000000000002Q6VF78") return { ok: false, value: ERR_INVALID_EXPORTER };
    if (this.state.submissionsByShipment.has(shipmentId)) return { ok: false, value: ERR_SUBMISSION_ALREADY_EXISTS };
    if (this.getUserRole(this.caller).value !== "importer") return { ok: false, value: ERR_NOT_AUTHORIZED };
    if (!this.state.userRegistryContract) return { ok: false, value: ERR_USER_REGISTRY_NOT_SET };

    this.stxTransfers.push({ amount: this.state.submissionFee, from: this.caller, to: this.state.userRegistryContract });

    const id = this.state.nextSubmissionId;
    const submission: Submission = {
      shipmentId,
      productType,
      quantity,
      co2Footprint,
      documentHash,
      origin,
      destination,
      timestamp: this.blockHeight,
      submitter: this.caller,
      emissionUnit,
      currency,
      status: "pending",
      importer,
      exporter,
    };
    this.state.submissions.set(id, submission);
    this.state.submissionsByShipment.set(shipmentId, id);
    this.state.nextSubmissionId++;
    return { ok: true, value: id };
  }

  getSubmission(id: number): Submission | null {
    return this.state.submissions.get(id) || null;
  }

  updateSubmission(id: number, updateCo2Footprint: number, updateQuantity: number, updateStatus: string): Result<boolean> {
    const submission = this.state.submissions.get(id);
    if (!submission) return { ok: false, value: false };
    if (submission.submitter !== this.caller) return { ok: false, value: false };
    if (updateCo2Footprint <= 0) return { ok: false, value: false };
    if (updateQuantity <= 0) return { ok: false, value: false };
    if (!["pending", "verified", "rejected"].includes(updateStatus)) return { ok: false, value: false };
    if (this.getUserRole(this.caller).value !== "importer") return { ok: false, value: false };

    const updated: Submission = {
      ...submission,
      co2Footprint: updateCo2Footprint,
      quantity: updateQuantity,
      timestamp: this.blockHeight,
      status: updateStatus,
    };
    this.state.submissions.set(id, updated);
    this.state.submissionUpdates.set(id, {
      updateCo2Footprint,
      updateQuantity,
      updateTimestamp: this.blockHeight,
      updater: this.caller,
      updateStatus,
    });
    return { ok: true, value: true };
  }

  getSubmissionCount(): Result<number> {
    return { ok: true, value: this.state.nextSubmissionId };
  }

  checkSubmissionExistence(shipmentId: string): Result<boolean> {
    return { ok: true, value: this.state.submissionsByShipment.has(shipmentId) };
  }
}

describe("EmissionSubmission", () => {
  let contract: EmissionSubmissionMock;

  beforeEach(() => {
    contract = new EmissionSubmissionMock();
    contract.reset();
  });

  it("submits emission successfully", () => {
    contract.setUserRegistryContract("ST2TEST");
    const hash = new Uint8Array(32).fill(0);
    const result = contract.submitEmission(
      "SHIP001",
      "Steel",
      1000,
      5000,
      hash,
      "China",
      "EU",
      "tCO2e",
      "EUR",
      "ST3IMPORTER",
      "ST4EXPORTER"
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(0);

    const submission = contract.getSubmission(0);
    expect(submission?.shipmentId).toBe("SHIP001");
    expect(submission?.productType).toBe("Steel");
    expect(submission?.quantity).toBe(1000);
    expect(submission?.co2Footprint).toBe(5000);
    expect(submission?.origin).toBe("China");
    expect(submission?.destination).toBe("EU");
    expect(submission?.emissionUnit).toBe("tCO2e");
    expect(submission?.currency).toBe("EUR");
    expect(submission?.status).toBe("pending");
    expect(submission?.importer).toBe("ST3IMPORTER");
    expect(submission?.exporter).toBe("ST4EXPORTER");
    expect(contract.stxTransfers).toEqual([{ amount: 500, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects duplicate shipment ids", () => {
    contract.setUserRegistryContract("ST2TEST");
    const hash = new Uint8Array(32).fill(0);
    contract.submitEmission(
      "SHIP001",
      "Steel",
      1000,
      5000,
      hash,
      "China",
      "EU",
      "tCO2e",
      "EUR",
      "ST3IMPORTER",
      "ST4EXPORTER"
    );
    const result = contract.submitEmission(
      "SHIP001",
      "Aluminum",
      2000,
      10000,
      hash,
      "India",
      "US",
      "kgCO2e",
      "USD",
      "ST5IMPORTER",
      "ST6EXPORTER"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_SUBMISSION_ALREADY_EXISTS);
  });

  it("rejects non-authorized caller", () => {
    contract.setUserRegistryContract("ST2TEST");
    contract.userRoles.set("ST1TEST", "verifier");
    const hash = new Uint8Array(32).fill(0);
    const result = contract.submitEmission(
      "SHIP002",
      "Steel",
      1000,
      5000,
      hash,
      "China",
      "EU",
      "tCO2e",
      "EUR",
      "ST3IMPORTER",
      "ST4EXPORTER"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_NOT_AUTHORIZED);
  });

  it("rejects submission without registry contract", () => {
    const hash = new Uint8Array(32).fill(0);
    const result = contract.submitEmission(
      "SHIP003",
      "Steel",
      1000,
      5000,
      hash,
      "China",
      "EU",
      "tCO2e",
      "EUR",
      "ST3IMPORTER",
      "ST4EXPORTER"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_USER_REGISTRY_NOT_SET);
  });

  it("rejects invalid quantity", () => {
    contract.setUserRegistryContract("ST2TEST");
    const hash = new Uint8Array(32).fill(0);
    const result = contract.submitEmission(
      "SHIP004",
      "Steel",
      0,
      5000,
      hash,
      "China",
      "EU",
      "tCO2e",
      "EUR",
      "ST3IMPORTER",
      "ST4EXPORTER"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_QUANTITY);
  });

  it("rejects invalid co2 footprint", () => {
    contract.setUserRegistryContract("ST2TEST");
    const hash = new Uint8Array(32).fill(0);
    const result = contract.submitEmission(
      "SHIP005",
      "Steel",
      1000,
      0,
      hash,
      "China",
      "EU",
      "tCO2e",
      "EUR",
      "ST3IMPORTER",
      "ST4EXPORTER"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_CO2_FOOTPRINT);
  });

  it("rejects invalid emission unit", () => {
    contract.setUserRegistryContract("ST2TEST");
    const hash = new Uint8Array(32).fill(0);
    const result = contract.submitEmission(
      "SHIP006",
      "Steel",
      1000,
      5000,
      hash,
      "China",
      "EU",
      "invalid",
      "EUR",
      "ST3IMPORTER",
      "ST4EXPORTER"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_EMISSION_UNIT);
  });

  it("updates submission successfully", () => {
    contract.setUserRegistryContract("ST2TEST");
    const hash = new Uint8Array(32).fill(0);
    contract.submitEmission(
      "SHIP007",
      "Steel",
      1000,
      5000,
      hash,
      "China",
      "EU",
      "tCO2e",
      "EUR",
      "ST3IMPORTER",
      "ST4EXPORTER"
    );
    const result = contract.updateSubmission(0, 6000, 1500, "verified");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const submission = contract.getSubmission(0);
    expect(submission?.co2Footprint).toBe(6000);
    expect(submission?.quantity).toBe(1500);
    expect(submission?.status).toBe("verified");
    const update = contract.state.submissionUpdates.get(0);
    expect(update?.updateCo2Footprint).toBe(6000);
    expect(update?.updateQuantity).toBe(1500);
    expect(update?.updateStatus).toBe("verified");
    expect(update?.updater).toBe("ST1TEST");
  });

  it("rejects update for non-existent submission", () => {
    contract.setUserRegistryContract("ST2TEST");
    const result = contract.updateSubmission(99, 6000, 1500, "verified");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects update by non-submitter", () => {
    contract.setUserRegistryContract("ST2TEST");
    const hash = new Uint8Array(32).fill(0);
    contract.submitEmission(
      "SHIP008",
      "Steel",
      1000,
      5000,
      hash,
      "China",
      "EU",
      "tCO2e",
      "EUR",
      "ST3IMPORTER",
      "ST4EXPORTER"
    );
    contract.caller = "ST3FAKE";
    const result = contract.updateSubmission(0, 6000, 1500, "verified");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("sets submission fee successfully", () => {
    contract.setUserRegistryContract("ST2TEST");
    const result = contract.setSubmissionFee(1000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.submissionFee).toBe(1000);
    const hash = new Uint8Array(32).fill(0);
    contract.submitEmission(
      "SHIP009",
      "Steel",
      1000,
      5000,
      hash,
      "China",
      "EU",
      "tCO2e",
      "EUR",
      "ST3IMPORTER",
      "ST4EXPORTER"
    );
    expect(contract.stxTransfers).toEqual([{ amount: 1000, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects submission fee change without registry contract", () => {
    const result = contract.setSubmissionFee(1000);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("returns correct submission count", () => {
    contract.setUserRegistryContract("ST2TEST");
    const hash = new Uint8Array(32).fill(0);
    contract.submitEmission(
      "SHIP010",
      "Steel",
      1000,
      5000,
      hash,
      "China",
      "EU",
      "tCO2e",
      "EUR",
      "ST3IMPORTER",
      "ST4EXPORTER"
    );
    contract.submitEmission(
      "SHIP011",
      "Aluminum",
      2000,
      10000,
      hash,
      "India",
      "US",
      "kgCO2e",
      "USD",
      "ST5IMPORTER",
      "ST6EXPORTER"
    );
    const result = contract.getSubmissionCount();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(2);
  });

  it("checks submission existence correctly", () => {
    contract.setUserRegistryContract("ST2TEST");
    const hash = new Uint8Array(32).fill(0);
    contract.submitEmission(
      "SHIP012",
      "Steel",
      1000,
      5000,
      hash,
      "China",
      "EU",
      "tCO2e",
      "EUR",
      "ST3IMPORTER",
      "ST4EXPORTER"
    );
    const result = contract.checkSubmissionExistence("SHIP012");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const result2 = contract.checkSubmissionExistence("NONEXISTENT");
    expect(result2.ok).toBe(true);
    expect(result2.value).toBe(false);
  });

  it("rejects submission with empty shipment id", () => {
    contract.setUserRegistryContract("ST2TEST");
    const hash = new Uint8Array(32).fill(0);
    const result = contract.submitEmission(
      "",
      "Steel",
      1000,
      5000,
      hash,
      "China",
      "EU",
      "tCO2e",
      "EUR",
      "ST3IMPORTER",
      "ST4EXPORTER"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_SHIPMENT_ID);
  });

  it("rejects submission with max submissions exceeded", () => {
    contract.setUserRegistryContract("ST2TEST");
    contract.state.maxSubmissions = 1;
    const hash = new Uint8Array(32).fill(0);
    contract.submitEmission(
      "SHIP014",
      "Steel",
      1000,
      5000,
      hash,
      "China",
      "EU",
      "tCO2e",
      "EUR",
      "ST3IMPORTER",
      "ST4EXPORTER"
    );
    const result = contract.submitEmission(
      "SHIP015",
      "Aluminum",
      2000,
      10000,
      hash,
      "India",
      "US",
      "kgCO2e",
      "USD",
      "ST5IMPORTER",
      "ST6EXPORTER"
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_SUBMISSIONS_EXCEEDED);
  });

  it("sets registry contract successfully", () => {
    const result = contract.setUserRegistryContract("ST2TEST");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.userRegistryContract).toBe("ST2TEST");
  });

  it("rejects invalid registry contract", () => {
    const result = contract.setUserRegistryContract("SP000000000000000000002Q6VF78");
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });
});