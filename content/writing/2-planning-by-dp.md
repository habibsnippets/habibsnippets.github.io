---
title: 2. Planning by DP
date: 2026-12-01
description: "DP in MDPs: From Zero to Policy Iteration"
---
## DP in MDPs: From Zero to Policy Iteration

I struggled a lot while using dynamic programming back in college when I was studying data structures and algorithms. So when I came across this term again in the third lecture of David Silver's RL course, my initial reaction was 

![ahshit](/assets/writing-studio/2-planning-by-dp/ahshit.jpeg)


But then I started understanding the concepts step by step and applied them to a small toy example to see how dynamic programming works—which is basically breaking down a long sequential problem into an approach where you first figure out the first step at that very time and the rest later, store the score of each state, and repeatedly improve the plan until nothing better exists. 

So after understanding it, I thought let's try to write about this as well. Maybe this might help someone out there who also struggles with fancy terms in equations and concepts that seem too complicated. 

The toy example that I will use, or tbh the example Neon used to teach me, is that of a robot delivery car. 

> Also, I am assuming that you are aware of basic terms related to RL like policy, state, action, reward, discount factor, etc.

### What the name **Dynamic Programming** means:

- Dynamic: the problem unfolds sequentially over time.
- Programming: a way to mathematically optimize a function (policy in the case of RL).

DP is used to plan in a known MDP, meaning that you already know the transition probabilities (P) and the rewards (R).

### 2. Warm-Up: Immediate reward vs total return 

Before going further into DP, we need one ground truth: a state's value is its total future reward (return $G_{t}$), not just the next step's reward.

**Mini Problem**
![diagram](/assets/writing-studio/2-planning-by-dp/diagram-20261203-103639.png)
In the above problem, the robot starts from `A` with no discount factor ($\gamma = 1$):
- `Left:` gives reward of `+4` and ends at goal `T`
- `Right:` gives reward of `+1` and lands in `B`, and from `B` the only move that is possible is towards goal `T`, which gives a reward of `+10`
  
Now which action will give us a higher value from `A`?

It is very clear from the above example that `Right` is a better option since `Left` gives a total reward of `+4`, while `Right` gives a total reward of `1 + 10 = 11`. Picking `Left` over `Right` is what we call a myopic trap, as you are just looking at the immediate reward of `+4` being greater than `+1`. We need to look at the full return.

### The toy example: Delivery Robot

![diagram](/assets/writing-studio/2-planning-by-dp/diagram-20261203-104306.png)

What is what in the above diagram:

- States: `S` (start), `C` (charge), `G` (goal, terminal: `v(G) = 0` always)
- Discount factor: $\gamma = 0.5$
- From `S`:
  - `Fast`: 50% chance `+3` to `G`, 50% chance `+0` back to `S`
  - `Safe`: 100% chance to `C` with a reward of `+1`
- From `C`:
  - `Deliver`: 100% chance to `G` with a reward of `+6`
  - `Wait`: 100% chance of going back to `C` with a reward of `+0`

### 4. The Bellman Split ("Now" + "Later")

Look at state `S` under action `Fast`: 50% of the time it loops back into the same state with a reward of 0, and this loop can occur 1 time, 2 times, or forever—so it is impossible for us to list all of the paths and add them up. 

Instead, what we do is split the return $G_{t}$ into 2 parts: *this step + everything that will come after*. 

1. First, let us start from the definition of return:
  
$$G_{t} = R_{t+1} + \gamma R_{t+2} + \gamma^{2} R_{t+3} + \dots$$

2. Factor out $\gamma$:

$$G_{t} = R_{t+1} + \gamma (R_{t+2} + \gamma R_{t+3} + \dots) = R_{t+1} + \gamma G_{t+1}$$

> From the **Law of Total Expectation** and the **Markov Property**: once we land in a state $s'$, the future only depends on that state $s'$—not how we got there—so the average future from $s'$ is literally $v_{\pi}(s')$.

3. Take the expected value starting from $S_{t} = s$ under policy $\pi$:

$$v_\pi(s) = \mathbb{E}_\pi [R_{t+1} + \gamma v_\pi(S_{t+1}) \mid S_{t} = s]$$

**Working `S` under `Fast` by hand**

So there are 2 paths that are possible: going to goal `G` or returning back to state `S`. 

* Branch 1 (to `G`, prob = 0.5): $0.5 \times (3 + 0.5 \cdot 0) = 1.5$
* Branch 2 (to `S`, prob = 0.5): $0.5 \times (0 + 0.5 \cdot v(S)) = 0.25 \cdot v(S)$

> In plain English, the total expected value is simply the expected immediate reward + discount factor × value of the state you land in.

* Combine the above 2 to get $v_{\pi}(S)$:

$$v_\pi(S) = 1.5 + 0.25v_\pi(S) \implies 0.75v_\pi(S) = 1.5 \implies v_\pi(S) = 2$$

### Mini exercise

Now let us switch to policy `S -> Safe`, `C -> Deliver`. Using the Bellman split, we will compute $v_{\pi}(C)$ and $v_{\pi}(S)$:

1. First, we will calculate $v_{\pi}(C)$:

$$v_\pi(C) = 6 + 0.5 \cdot v(G) = 6 + 0.5(0) = 6$$

> Basically the immediate reward of 6 that we will get when we go to `G` from `C`, plus the discounted value of arriving in state `G` (which is 0 since `v(G) = 0`).

2. Now we will calculate $v_{\pi}(S)$:

$$v_\pi(S) = 1 + 0.5 \cdot v_\pi(C) = 1 + 0.5(6) = 4$$

> Again, adding the immediate reward of going to state `C` with probability 1.0 to the discounted value of reaching state `C`, which we calculated in the previous step (`= 6`).

Notice how $v_{\pi}(S)$ depends on the policy: `Fast` gives us 2 while `Safe -> Deliver` gives us 4.

### 5. Why DP fits MDPs

DP works on any problem that has 2 properties:

1. **Optimal substructure:** The Bellman equation splits the problem into `1 step + subproblem from the next state`. Once you know $v(C)$, we never care about how we arrived at state `C`.
2. **Overlapping subproblems:** The value function $v_{\pi}(S)$ acts as a cache and stores the expected total future rewards from each state so that it is computed once and reused again and again.

### 6. Policy evaluation: algebraic vs iterative sweeps

So basically there are 2 ways to find $v_{\pi}$ for a fixed policy $\pi$. Both use the same Bellman rule—`reward + ` $\gamma \cdot v(\text{next})$—but the way the unknown values are handled is different. 

**Algebraic Way**

> "Solve unknowns directly."

Let us solve it for the policy `S -> Fast`, `C -> Wait`:

$$v_{\pi_0}(S) = 1.5 + 0.25v_{\pi_0}(S) \implies 0.75v_{\pi_0}(S) = 1.5 \implies v_{\pi_0}(S) = 2$$

$$v_{\pi_0}(C) = 0 + 0.5v_{\pi_0}(C) \implies v_{\pi_0}(C) = 0$$

**The catch:** Solving $n$ coupled equations takes $O(n^3)$ operations. For $n = 10{,}000$ states, that's $10^{12}$ operations—way too slow.

**Iterative Policy Evaluation** (Bellman Sweeps)

> "Skip algebra, take a blind guess and repeatedly plug sweep k-1's table into the Bellman equation."

$$v_{k+1}(s) = \mathbb{E}_\pi[R_{t+1} + \gamma v_{k}(S_{t+1}) \mid S_{t} = s]$$

**Sweep-by-sweep table for $\pi_0$ (`S → Fast`, `C → Wait`):**
| Sweep $k$ | $v_k(S) = 1.5 + 0.25\,v_{k-1}(S)$ | $v_k(C) = 0 + 0.5\,v_{k-1}(C)$ |
| --- | --- | --- |
| 0 (guess) | `0` | `0` |
| 1 | `1.5 + 0.25(0) = 1.5` | `0` |
| 2 | `1.5 + 0.25(1.5) = 1.875` | `0` |
| 3 | `1.5 + 0.25(1.875) = 1.96875` | `0` |
| $k \to \infty$ | `2` | `0` |

Since $\gamma$ is less than 1, the error shrinks each sweep until the table converges to the exact same answers: 2 and 0.

### 7. Policy improvement and iteration 

Policy evaluation only scores a policy. To find the best policy $\pi_*$, we alternate two steps:

1. Evaluate the current policy $\pi_{k}$ to get $v_{\pi_k}$.
2. Improve greedily: $\pi_{k+1} = \text{greedy}(v_{\pi_k})$ — at every state, pick the action maximizing `expected(reward + ` $\gamma v_{\pi_k}(\text{next})$`)`.

Why is a single greedy step not enough?

Start with policy $\pi_0$: `S -> Fast`, `C -> Wait`, whose evaluated table is $v_{\pi_0} = \{S:2,\; C:0\}$.

Now run iteration 1's greedy step using the frozen table $\{S:2,\; C:0\}$:

* At `C`:
  * `Deliver`: `6 + 0.5(0) = 6`
  * `Wait`: `0 + 0.5(0) = 0`
  * Winner: `Deliver`
* At `S` (reading frozen `C = 0`):
  * `Fast`: `0.5(3) + 0.5(0 + 0.5 · 2) = 2`
  * `Safe`: `1 + 0.5(0) = 1`
  * Winner: still `Fast`

Why did `S` miss the `Safe` policy? Because it only looked at the frozen $v_{\pi_0}(C) = 0$, and it didn't know that `C` had upgraded to `Deliver`.

The second iteration fixes it:

1. Evaluate $\pi_1$ (`S -> Fast`, `C -> Deliver`):
   * $v_{\pi_1}(C) = 6 + 0.5(0) = 6$
   * $v_{\pi_1}(S) = 2$ (unchanged, since `Fast` never visits `C`)
2. Greedy Improvement ($\pi_2 = \text{greedy}(v_{\pi_1})$) using the new table $\{S:2,\; C:6\}$:
   * At `C`:
     * `Deliver`: `6 + 0.5(0) = 6`
     * `Wait`: `0 + 0.5` $v_{\pi_1}(C) = 3$
     * Winner at `C`: `Deliver`
   * At `S`:
     * `Fast`: `2` (same as before)
     * `Safe`: `1.0 + 0.5` $v_{\pi_1}(C) = 1 + 0.5(6) = 4$
     * Winner at `S`: `Safe`

Result of second iteration is `S -> Safe` and `C -> Deliver`.

Now the third iteration:

1. Evaluate $\pi_2$: $v_{\pi_2}(S) = 4,\; v_{\pi_2}(C) = 6$
2. Greedy Improve:
   * At `C`: `Deliver` (`6`) beats `Wait` (`3`)
   * At `S`: `Safe` (`4`) beats `Fast` ($0.5(3) + 0.5(0.5 \cdot 4) = 2.5$)
3. No action changed ($\pi_3 = \pi_2$) $\implies$ **STOP!** We have found $\pi_* = (\text{Safe}, \text{Deliver})$ and $v_* = (4, 6)$.

### 8. The Principle of Optimality

Any optimal policy from state $s$ splits into 2 parts:

1. An optimal first action $A_*$ from $s$, followed by
2. An optimal policy from every successor state $s'$.

Theorem: A policy $\pi$ achieves $v_{\pi}(s) = v_*(s)$ if and only if, for every state $s'$ reachable from $s$, $\pi$ achieves $v_{\pi}(s') = v_*(s')$.

**The reachable edge case**

1. Suppose the small world of our tiny robot has an island state `Z` that is unreachable from `S` and the policy pays terribly in `Z`. Does $\pi$ still achieve $v_{\pi}(S) = v_*(S)$?
   * Well, if there is a 0% chance of visiting `Z`, then no matter what $\pi$ does in `Z`, both $v_\pi(S)$ and $v_*(S)$ will be equal to 4.
   * So **YES**, $\pi$ will still be able to achieve $v_\pi(S) = v_*(S)$.

2. Another interesting edge case, continuing from the previous case: if, let us say, `Safe` has a 1% chance of accidentally leading to `Z` where the best action in `Z` gives `+100` reward while $\pi$ gets `0`, does $\pi$ still achieve $v_{\pi}(S) = v_*(S)$?

![diagram](/assets/writing-studio/2-planning-by-dp/diagram-20261203-144225.png)

* Optimal in `Z` (`+100`):

$$v_*(S) = 1 + 0.5(0.99 \cdot 6 + 0.01 \cdot 100) = 1 + 0.5(5.94 + 1.00) = 4.47$$

* Terrible in `Z` (`0`):

$$v_\pi(S) = 1 + 0.5(0.99 \cdot 6 + 0.01 \cdot 0) = 1 + 0.5(5.94 + 0) = 3.97$$

**Answer: No**, $3.97 < 4.47$. Any probability $> 0$ makes `Z` **reachable** and pulls down `S`'s expected value.

> Basically, in plain words, this 1% chance of reaching a state proves that only `0%` is unreachable—any probability $> 0\%$ makes `Z` reachable and breaks the optimality at `S`.
