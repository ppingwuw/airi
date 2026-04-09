## skill的原文要求：
参考 openspec\memory design.md  、  openspec\designing scheme.md

## 对现有subjectivity/SKILL.md的指导
1. 更改Dreamer的触发机制，由用户指示主动触发，由指令触发（这个与智能体无关）
2. Day layer的内容存储，Append-only, ISO 8601 timestamps, original context preserved以外，还需要附上关键词tag 如：感受 事件 主体等，方便后续的关键词第一步判断重点与非重点。
3. 68行，在Query Mental State不需要传递Response style (character-aligned)，这个style是由Inner Thought引导Main Agent的
