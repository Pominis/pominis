// The Ring, a small story for tests
VAR told = false
-> counter

=== counter ===
The pawnbroker holds the ring up to the lamp.
Broker: Where did you get this?
* "It was my mother's."
    ~ told = true
    Broker: Then she had better taste than you.
    -> price
* [Say nothing]
    He looks at your hands instead of the ring.
    -> price

=== price ===
Broker: Forty. Not a penny more.
+ {told} "She paid three hundred."
    Broker: I know. She bought it here.
    -> back_room
+ [Take the forty]
    -> street
+ [Put the ring back on]
    -> street_with_ring

=== back_room ===
He unlocks a drawer. In it lies the other half of the pair.
Broker: He never came for his. Take them both. Go.
-> END

=== street ===
Forty is less in your hand than it was on the counter.
-> END

=== street_with_ring ===
It is raining. The ring is warm.
-> END
