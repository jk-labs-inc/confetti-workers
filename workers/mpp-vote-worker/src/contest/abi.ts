import { parseAbi } from "viem";

export const CONTEST_ABI = parseAbi([
  "function state() view returns (uint8)",
  "function voteCurrency() view returns (address)",
  "function currentPricePerVote() view returns (uint256)",
  "function contestDeadline() view returns (uint256)",
  "function getProposal(uint256 proposalId) view returns ((address author, bool exists, string description))",
  "function proposalIsDeleted(uint256 proposalId) view returns (bool)",
  "function castVote(uint256 proposalId, uint256 numVotes) payable returns (uint256)",
]);
