# The Kitchen, a small story for tests
define m = Character("Mother", color="#c8ffc8")
define j = Character("Jonas")
default letter = False

label start:
    scene bg kitchen
    with fade
    "The kitchen smells of burnt milk."
    show mother tired
    m "You are home. Nobody told me."
    j "I wrote."
    menu:
        "Did she get the letter?"
        "Ask about the letter":
            $ letter = True
            m "It is behind the clock. I did not open it."
            jump supper
        "Hang up your coat":
            "The hook is still too high."
            jump supper

label supper:
    m "Your father eats at seven."
    j "Mother. He is dead."
    if letter:
        m "I know what is in the letter, Jonas."
    menu:
        "Lay the table for three":
            jump three
        "Lay the table for two":
            jump two

label three:
    "She nods at the third plate, as one thanks a guest."
    return

label two:
    "She counts the plates. Then she takes hers away as well."
    return
