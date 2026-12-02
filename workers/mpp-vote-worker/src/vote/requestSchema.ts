import { VOTE_CHAINS } from "../chains/tempo";

export const VOTE_SUMMARY =
  "Returns an unsigned Tempo transaction that casts whole votes on a Confetti contest entry from the proven wallet. It approves at most maxCost, casts the votes, then resets the approval to zero. Sign it and broadcast it yourself before validUntil.";

export const VOTE_REQUEST_BODY = {
  required: true,
  content: {
    "application/json": {
      schema: {
        type: "object",
        required: ["chain", "contestAddress", "proposalId", "payment"],
        properties: {
          chain: { type: "string", enum: VOTE_CHAINS.map(({ name }) => name) },
          contestAddress: {
            type: "string",
            pattern: "^0x[0-9a-fA-F]{40}$",
            description: "Address of the contest",
          },
          proposalId: {
            type: "string",
            pattern: "^[0-9]+$",
            description: "Id of the entry to vote on, as a string of digits",
          },
          payment: {
            type: "string",
            description:
              "Most OUSD to spend on votes, for example \"2.50\". Buys as many whole votes as it covers at the highest price before the quote expires",
          },
        },
      },
    },
  },
};
