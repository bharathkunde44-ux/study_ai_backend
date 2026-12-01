import type { ITextProvider, TextGenerationRequest, TextGenerationResult } from '../../core/types';

export class MockTextProvider implements ITextProvider {
  name = 'mock';

  isAvailable(): boolean {
    return true;
  }

  async generateAnswer(request: TextGenerationRequest): Promise<TextGenerationResult> {
    const text = this.buildMockResponse(request);
    return {
      text,
      provider: 'mock',
      model: 'heuristic-educational-engine-v1',
    };
  }

  async streamAnswer(
    request: TextGenerationRequest,
    onChunk: (chunk: string) => void,
    signal?: AbortSignal
  ): Promise<TextGenerationResult> {
    const fullText = this.buildMockResponse(request);
    const words = fullText.split(' ');
    const chunkSize = 3;

    for (let i = 0; i < words.length; i += chunkSize) {
      if (signal?.aborted) break;
      const chunk = (i === 0 ? '' : ' ') + words.slice(i, i + chunkSize).join(' ');
      onChunk(chunk);
      await new Promise((resolve) => setTimeout(resolve, 4));
    }

    return {
      text: fullText,
      provider: 'mock',
      model: 'heuristic-educational-engine-v1',
    };
  }

  private buildMockResponse(request: TextGenerationRequest): string {
    const q = request.question.trim();
    const lowerQ = q.toLowerCase();
    const persona = request.persona || 'Friendly';
    const isAcademic = persona === 'Academic';

    // 0. Conversation History & Previous Question Awareness
    if (
      (lowerQ.includes('previous') || lowerQ.includes('earlier') || lowerQ.includes('before') || lowerQ.includes('last')) &&
      (lowerQ.includes('question') || lowerQ.includes('asked') || lowerQ.includes('say') || lowerQ.includes('said') || lowerQ.includes('topic'))
    ) {
      const prevUserMsg = request.history?.slice().reverse().find((h) => h.role === 'user');
      if (prevUserMsg && prevUserMsg.content.trim()) {
        return isAcademic
          ? `### Historical Context Analysis\n\nYour previous question was: **"${prevUserMsg.content.trim()}"**.\n\n#### Contextual Overview:\n- We examined the core concepts and operational mechanisms related to this inquiry.\n- Please specify if you would like a deeper academic breakdown or further theoretical analysis of that topic.`
          : `Your previous question was: **"${prevUserMsg.content.trim()}"**! 😊\n\nWould you like to dive deeper into that, explore an example, or move on to something new? Let me know! 🚀`;
      } else {
        return isAcademic
          ? `### Historical Context Analysis\n\nSince this is the beginning of our conversation thread, there are no prior questions recorded in the session context.`
          : `Since this is the very beginning of our conversation thread, I don't have a record of any previous questions from you yet! 😊 Ask me any study question to get started!`;
      }
    }

    if (lowerQ.includes('inheritance') || lowerQ.includes('oop') || lowerQ.includes('polymorphism')) {
      return isAcademic
        ? `### Object-Oriented Paradigm: Conceptual Analysis

**Definition & Principle:**
In object-oriented programming, **Inheritance** is a mechanism wherein a derived class (*subclass*) inherits attributes and behaviors from a base class (*superclass*). This establishes an **is-a** relationship and facilitates code reuse and hierarchical abstraction.

\`\`\`typescript
// Superclass: General abstraction
class BiologicalEntity {
  constructor(public species: string) {}
  
  metabolize(): void {
    console.log("Metabolic pathways active.");
  }
}

// Subclass: Specialization
class Mammal extends BiologicalEntity {
  lactate(): void {
    console.log("Synthesizing nutrients for offspring.");
  }
}
\`\`\`

**Key Architectural Advantages:**
1. **Extensibility**: Facilitates modular polymorphism (overriding methods via dynamic dispatch).
2. **Maintainability**: Centralizes invariant domain logic within the ancestor node.
3. **Subtyping / Liskov Substitution**: Enables instances of the subclass to be substituted wherever the base type is expected.`
        : `### Understanding Inheritance: The Family Tree Analogy! 🌳

Imagine your parents have blue eyes and a talent for playing piano. When you are born, you naturally inherit those traits! You don't have to build your eyesight from scratch—you got it from your parents, but you can also learn brand new skills (like coding)!

In programming, **Inheritance** works the exact same way:
- **Parent Class (Superclass)**: Has common features (like eyes, height, name).
- **Child Class (Subclass)**: Gets everything from the parent, plus its own unique superpowers!

\`\`\`javascript
class Vehicle {
  startEngine() {
    return "Engine purrs to life... Vroom!";
  }
}

class ElectricCar extends Vehicle {
  chargeBattery() {
    return "Charging to 100% with green energy! ⚡";
  }
}

const myTesla = new ElectricCar();
console.log(myTesla.startEngine());   // Inherited from Vehicle!
console.log(myTesla.chargeBattery()); // Its own special superpower!
\`\`\`

**Quick Summary**:
- Saves you from writing repetitive code.
- Keeps your project neat and organized!`;
    }

    if (lowerQ.includes('photosynthesis')) {
      return `### Biological Mechanism: Photosynthesis

Photosynthesis is the fundamental biochemical process by which photoautotrophs convert light energy into chemical energy stored in glucose:

$$6CO_2 + 6H_2O + \\text{photons} \\xrightarrow{\\text{Chlorophyll}} C_6H_{12}O_6 + 6O_2$$

#### Core Stages:
1. **Light-Dependent Reactions** (Thylakoid Membrane): Photolysis of $H_2O$ produces ATP and NADPH while releasing $O_2$.
2. **Light-Independent Reactions / Calvin Cycle** (Stroma): Fixation of atmospheric $CO_2$ through RuBisCO into Glyceraldehyde 3-phosphate (G3P).`;
    }

    return isAcademic
      ? `### Academic Analysis & Breakdown

Regarding your inquiry: **"${q}"**

1. **Theoretical Foundation:**
   The fundamental premise of this concept hinges upon structured axiomatic rules and empirical observations in the domain.
   
2. **Core Operational Mechanism:**
   When analyzing the underlying systems, primary interactions occur predictably under standard environmental constraints.

3. **Key Academic Takeaways:**
   - Rigorous definition of foundational principles prevents ambiguity.
   - Empirical validation remains essential across diverse test conditions.`
      : `### Great Question! Here is the Simple Breakdown ✨

You asked about: **"${q}"**

Here are the 3 most important things you need to know:
1. **The Big Picture**: Think of this concept like a building block in your overall study toolkit.
2. **How It Works**: When step A happens, it triggers step B, giving you the final result without unnecessary complexity!
3. **Pro Study Tip**: When reviewing for exams, connect this idea to real-world examples to make it stick in your memory.

Feel free to ask a follow-up question or ask for an example!`;
  }
}
