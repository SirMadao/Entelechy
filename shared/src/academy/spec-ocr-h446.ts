/**
 * OCR A-level Computer Science (H446): the specification's content codes
 * (D-040), for the two exams. Component 03 is the programming project, which
 * has no paper. Titles are the specification's headings (version 2.5, read
 * 16 December 2026); the last field is extra search words drawn from what each
 * point covers, so typing "binary search" finds 2.3.1.
 */
import type { SubjectSpec } from "./subjects";

export const OCR_CS_H446: SubjectSpec = {
  id: "ocr-h446",
  name: "OCR Computer Science",
  fullName: "OCR A-level Computer Science (H446)",
  components: {
    P1: { name: "Computer systems", marks: 140, sections: ["1.1", "1.2", "1.3", "1.4", "1.5"] },
    P2: { name: "Algorithms and programming", marks: 140, sections: ["2.1", "2.2", "2.3"] },
  },
  sections: {
    "1.1": "Processors, input, output and storage",
    "1.2": "Software and software development",
    "1.3": "Exchanging data",
    "1.4": "Data types, data structures and algorithms",
    "1.5": "Legal, moral, cultural and ethical issues",
    "2.1": "Elements of computational thinking",
    "2.2": "Problem solving and programming",
    "2.3": "Algorithms",
  },
  sectionOf: (code) => code.slice(0, code.lastIndexOf(".")),
  topics: [
    ["1.1.1", "Structure and function of the processor", "cpu alu control unit registers fetch decode execute cycle pipelining von neumann harvard"],
    ["1.1.2", "Types of processor", "cisc risc gpu multicore parallel"],
    ["1.1.3", "Input, output and storage", "ram rom virtual storage magnetic optical flash ssd"],
    ["1.2.1", "Systems software", "operating system memory management paging segmentation interrupts scheduling bios drivers virtual machines"],
    ["1.2.2", "Applications generation", "utilities open source closed source translators interpreter compiler assembler stages of compilation linkers loaders libraries"],
    ["1.2.3", "Software development", "waterfall agile extreme programming spiral rad methodologies"],
    ["1.2.4", "Types of programming language", "paradigms procedural assembly little man computer addressing modes object oriented classes inheritance polymorphism encapsulation"],
    ["1.3.1", "Compression, encryption and hashing", "lossy lossless run length dictionary symmetric asymmetric"],
    ["1.3.2", "Databases", "relational normalisation sql entity relationship primary foreign key acid transactions"],
    ["1.3.3", "Networks", "tcp ip layers protocols lan wan packet circuit switching firewalls client server peer to peer dns"],
    ["1.3.4", "Web technologies", "html css javascript search engine pagerank server side client side processing"],
    ["1.4.1", "Data types", "binary hexadecimal floating point normalisation two's complement sign magnitude bitwise ascii unicode"],
    ["1.4.2", "Data structures", "arrays records lists tuples stacks queues linked lists trees graphs hash tables"],
    ["1.4.3", "Boolean algebra", "logic gates karnaugh maps de morgan simplification flip flops adders"],
    ["1.5.1", "Computing related legislation", "data protection act computer misuse act copyright regulation of investigatory powers"],
    ["1.5.2", "Moral and ethical issues", "artificial intelligence surveillance censorship environment privacy"],
    ["2.1.1", "Thinking abstractly", "abstraction"],
    ["2.1.2", "Thinking ahead", "inputs outputs preconditions caching reusable components"],
    ["2.1.3", "Thinking procedurally", "decomposition sub procedures"],
    ["2.1.4", "Thinking logically", "decision points conditions"],
    ["2.1.5", "Thinking concurrently", "parallel concurrent processing"],
    ["2.2.1", "Programming techniques", "sequence iteration branching recursion global local variables modularity functions procedures parameters by value by reference ide object oriented"],
    ["2.2.2", "Computational methods", "problem recognition decomposition divide and conquer backtracking data mining heuristics performance modelling pipelining visualisation"],
    ["2.3.1", "Algorithms", "big o complexity binary search linear search bubble insertion merge quick sort stacks queues trees graphs depth first breadth first dijkstra a star shortest path traversal"],
  ],
};
